# Builds the demo pages and copies them to the server (served by Caddy from /srv/solvarv).
# Run from PowerShell in the repo:  npm run deploy
# Where to copy it is not kept in the repo. Set SOLVARV_DEPLOY_HOST to an SSH target: a host from
# your ~/.ssh/config, which then also holds the user and the key, or user@address.
# Usually not needed: the server deploys main by itself within 2 minutes of a change (tools/autodeploy).
# A deploy from here stays live only until the next change to main.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

$hostName = $env:SOLVARV_DEPLOY_HOST
if (-not $hostName) { throw "Set SOLVARV_DEPLOY_HOST to the SSH target of the server, for example a host from ~/.ssh/config." }
# A key is only needed here when the SSH config does not name one.
$opts = if ($env:SOLVARV_DEPLOY_KEY) { @("-i", $env:SOLVARV_DEPLOY_KEY, "-o", "IdentitiesOnly=yes") } else { @() }

function Invoke-Checked { & $args[0] $args[1..($args.Count - 1)]; if ($LASTEXITCODE) { throw "$($args[0]) failed ($LASTEXITCODE)" } }

Invoke-Checked npm.cmd run build:demo
# Upload to a fresh folder, then swap it in, so visitors never see half a site.
Invoke-Checked ssh @opts $hostName "rm -rf /srv/solvarv.new && mkdir -p /srv/solvarv.new"
Invoke-Checked scp @opts -r site/index.html site/assets site/year site/day site/space site/clock site/lines "${hostName}:/srv/solvarv.new/"
Invoke-Checked ssh @opts $hostName "chmod -R a+rX /srv/solvarv.new && rm -rf /srv/solvarv.old && { [ -d /srv/solvarv ] && mv /srv/solvarv /srv/solvarv.old || true; } && mv /srv/solvarv.new /srv/solvarv && rm -rf /srv/solvarv.old"
Write-Host "Deployed: https://solvarv.xyz"
