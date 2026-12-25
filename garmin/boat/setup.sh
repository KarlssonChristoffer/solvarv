#!/usr/bin/env bash
# Sets a boat sandbox up to build the watch face and look at it in Garmin's simulator.
# Run it once in the base sandbox, after ~/ciq-pack.tar.gz (from pack.py) has been put there:
#
#   bash ~/boat/setup.sh
#
# The sessions are forks of that sandbox, so they start with all of this in place. It ends by saying
# which of the simulator's libraries are still missing, if any.
set -euo pipefail

SDK=connectiq-sdk-lin-9.3.1-2026-12-07-7ab200325
REPO=https://github.com/KarlssonChristoffer/solvarv.git

echo "== packages"
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
  openjdk-17-jre-headless unzip imagemagick xdotool python3-venv >/dev/null
sudo update-alternatives --set java /usr/lib/jvm/java-17-openjdk-amd64/bin/java
# The simulator is a GTK program. Which of these it needs depends on the SDK, and some names only
# exist on some Ubuntu versions, so each one is tried on its own.
for p in libwebkit2gtk-4.1-0 libwebkit2gtk-4.0-37 libgtk-3-0t64 libusb-1.0-0 libsecret-1-0 \
         libjpeg-turbo8 libpng16-16t64 libsm6 libxtst6 libnotify4 libsoup-3.0-0; do
  if sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$p" >/dev/null 2>&1; then
    echo "  installed $p"
  else
    echo "  not available: $p"
  fi
done

echo "== Connect IQ SDK"
mkdir -p ~/ciq ~/out/shots
if [ ! -d ~/ciq/sdk ]; then
  curl -fsSL -o /tmp/sdk.zip "https://developer.garmin.com/downloads/connect-iq/sdks/$SDK.zip"
  unzip -q /tmp/sdk.zip -d ~/ciq/sdk
  rm /tmp/sdk.zip
fi
chmod +x ~/ciq/sdk/bin/* || true

echo "== device files and fonts"
tar -xzf ~/ciq-pack.tar.gz -C ~
echo "$HOME/ciq/sdk/" > ~/.Garmin/ConnectIQ/current-sdk.cfg
echo "  $(ls ~/.Garmin/ConnectIQ/Devices | wc -l) watches"

echo "== Python for tools/make_assets.py"
python3 -m venv ~/venv
~/venv/bin/pip install -q numpy pillow scipy fonttools brotli

echo "== a throwaway developer key"
# Only for building and the simulator here. The store key never comes to a sandbox: the store
# package is built on the PC.
if [ ! -f ~/ciq/throwaway_key.der ]; then
  openssl genrsa -out /tmp/k.pem 4096 2>/dev/null
  openssl pkcs8 -topk8 -inform PEM -outform DER -in /tmp/k.pem -out ~/ciq/throwaway_key.der -nocrypt
  rm /tmp/k.pem
fi

echo "== git"
# The same author as the repository's own history, which is already public.
git config --global user.name "Christoffer Karlsson"
git config --global user.email "58939325+KarlssonChristoffer@users.noreply.github.com"
[ -d ~/solvarv ] || git clone -q "$REPO" ~/solvarv

cat > ~/.ciqrc <<EOF
export CIQ_SDK=\$HOME/ciq/sdk
export CIQ_KEY=\$HOME/ciq/throwaway_key.der
export CIQ_FONT=\$HOME/ciq/familjen-grotesk.woff2
export PATH=\$CIQ_SDK/bin:\$HOME/venv/bin:\$HOME/boat:\$PATH
export DISPLAY=\${DISPLAY:-:0}
EOF
grep -q ciqrc ~/.bashrc || echo '. ~/.ciqrc' >> ~/.bashrc
grep -q ciqrc ~/.profile || echo '. ~/.ciqrc' >> ~/.profile
chmod +x ~/boat/*.sh

echo "== check"
. ~/.ciqrc
java -version 2>&1 | head -1
monkeyc --version 2>&1 | head -1 || true
missing=$(ldd "$CIQ_SDK/bin/simulator" 2>/dev/null | grep "not found" || true)
if [ -n "$missing" ]; then
  echo "simulator is missing libraries:"
  echo "$missing"
else
  echo "simulator: every library found"
fi
