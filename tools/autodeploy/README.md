# Automatic deploys

solvarv.xyz deploys itself from GitHub's `main`. These files are what runs on the server; this folder is a copy, kept here so the setup can be read and installed again.

- `solvarv-autodeploy.timer` starts the service 2 minutes after boot, and 2 minutes after each run.
- `solvarv-autodeploy.service` runs the script once.
- `solvarv-autodeploy` fetches `main`, and stops if that commit is already live. Otherwise it builds the demo page and swaps it into `/srv/solvarv`, where Caddy serves it.

So a merge into `main` is live about 2 minutes later. `npm run deploy` (`tools/deploy.ps1`) still works for a one-off deploy, but the next change to `main` replaces it.

## On the server

| What | Where |
| --- | --- |
| Script | `/usr/local/bin/solvarv-autodeploy` |
| Service and timer | `/etc/systemd/system/solvarv-autodeploy.{service,timer}` |
| User that fetches and builds | `solvarv-deploy` (system user, no shell), home `/var/lib/solvarv-deploy` |
| Clone of the repo | `/var/lib/solvarv-deploy/repo` |
| Commit that is live | `/var/lib/solvarv-deploy/deployed` |
| Logs | `journalctl -u solvarv-autodeploy` |

`solvarv-deploy` fetches the repo with its own SSH key, `/var/lib/solvarv-deploy/.ssh/id_ed25519`. That key is a read-only deploy key on GitHub. Only the swap into `/srv` runs as root. `npm ci` and the build run as `solvarv-deploy`.

Assets from earlier builds stay in `/srv/solvarv/assets` for 14 days. Browsers and Cloudflare can keep an old `index.html` for hours, and it must still find its files.

## Installing it again

As root on the server, with this folder copied to `/tmp/autodeploy`:

```sh
useradd --system --create-home --home-dir /var/lib/solvarv-deploy --shell /usr/sbin/nologin solvarv-deploy
install -d -m 700 -o solvarv-deploy -g solvarv-deploy /var/lib/solvarv-deploy/.ssh
runuser -u solvarv-deploy -- ssh-keygen -q -t ed25519 -N "" -f /var/lib/solvarv-deploy/.ssh/id_ed25519
# Add the .pub as a read-only deploy key on GitHub. Check the fingerprint against GitHub's published one:
ssh-keyscan -t ed25519 github.com > /var/lib/solvarv-deploy/.ssh/known_hosts && ssh-keygen -lf /var/lib/solvarv-deploy/.ssh/known_hosts
runuser -u solvarv-deploy -- git clone --branch main git@github.com:KarlssonChristoffer/solvarv.git /var/lib/solvarv-deploy/repo
install -m 755 /tmp/autodeploy/solvarv-autodeploy /usr/local/bin/
install -m 644 /tmp/autodeploy/solvarv-autodeploy.service /tmp/autodeploy/solvarv-autodeploy.timer /etc/systemd/system/
systemctl daemon-reload && systemctl start solvarv-autodeploy.service && systemctl enable --now solvarv-autodeploy.timer
```

To deploy at once without waiting: `systemctl start solvarv-autodeploy.service`. To pause automatic deploys: `systemctl disable --now solvarv-autodeploy.timer`.
