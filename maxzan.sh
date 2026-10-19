#!/usr/bin/env bash
# Maxzan launcher.
#   ./maxzan.sh            ilovani ishga tushiradi va brauzerda ochadi
#   ./maxzan.sh --install  `maxzan` buyrug'i va "Maxzan" ilova belgisini qo'shadi
# Portlar: backend 8010 (Beatframe 8000/8001 bilan to'qnashmasligi uchun), frontend 5173.
set -e
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
cd "$DIR"
BACK_PORT=8010
WEB_PORT=5173
URL="http://localhost:$WEB_PORT"

if [ "$1" = "--install" ]; then
  mkdir -p "$HOME/.local/bin" "$HOME/.local/share/applications"
  chmod +x "$DIR/maxzan.sh" "$DIR"/scripts/*.sh
  ln -sf "$DIR/maxzan.sh" "$HOME/.local/bin/maxzan"
  cat > "$HOME/.local/share/applications/maxzan.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Maxzan
Comment=Do'kon uchun tovar va ombor hisobi
Exec="$DIR/maxzan.sh"
Icon=$DIR/frontend/public/icon-512.png
Terminal=true
Categories=Office;Finance;
DESKTOP
  update-desktop-database "$HOME/.local/share/applications" 2>/dev/null || true
  echo "✓ O'rnatildi."
  echo "  • Yangi terminalda 'maxzan' deb yozing"
  echo "  • Yoki ilovalar menyusida 'Maxzan' ni qidiring (dock'ga qadab qo'yish mumkin)"
  exit 0
fi

port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

# Allaqachon ishlayaptimi? Faqat brauzerni ochamiz.
if port_open "$WEB_PORT" && port_open "$BACK_PORT"; then
  xdg-open "$URL" >/dev/null 2>&1 &
  echo "Maxzan allaqachon ishlayapti → $URL"
  sleep 1
  exit 0
fi

for cmd in uv npm docker; do
  if ! command -v "$cmd" >/dev/null; then
    echo "'$cmd' topilmadi. README.md dagi o'rnatish bo'limiga qarang."
    read -r -p "Yopish uchun Enter bosing" _
    exit 1
  fi
done

echo "Maxzan ishga tushmoqda… (to'xtatish uchun shu oynani yoping yoki Ctrl+C)"

"$DIR/scripts/db.sh"
for _ in $(seq 1 30); do
  docker exec maxzan-postgres pg_isready -U maxzan -q 2>/dev/null && break
  sleep 1
done

cd "$DIR/backend"
[ -f .env ] || cp .env.example .env
uv sync -q
uv run python manage.py migrate -v 0
uv run python manage.py runserver "127.0.0.1:$BACK_PORT" &
BACK_PID=$!

cd "$DIR/frontend"
[ -d node_modules ] || npm install
npm run dev -- --port "$WEB_PORT" --strictPort &
WEB_PID=$!

cleanup() { pkill -P $BACK_PID 2>/dev/null; kill $BACK_PID $WEB_PID 2>/dev/null; pkill -f "vite --port $WEB_PORT" 2>/dev/null; exit 0; }
trap cleanup EXIT INT TERM HUP

for _ in $(seq 1 60); do
  port_open "$WEB_PORT" && port_open "$BACK_PORT" && break
  sleep 0.5
done
xdg-open "$URL" >/dev/null 2>&1 &
echo "✓ Maxzan ochildi → $URL"
wait
