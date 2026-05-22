#!/bin/zsh

PROJECT_DIR="/Users/centaurus/Documents/数据看板"
APP_URL="http://127.0.0.1:3000"

cd "$PROJECT_DIR" || exit 1

if ! command -v npm >/dev/null 2>&1; then
  echo "没有找到 npm。请先安装 Node.js LTS，然后重新运行这个启动器。"
  read -r "?按回车关闭..."
  exit 1
fi

if [ ! -d node_modules ]; then
  npm install
fi

echo "正在清理旧的看板进程..."
for port in 3000 3001 3010; do
  pids=$(lsof -tiTCP:$port -sTCP:LISTEN 2>/dev/null)
  if [ -n "$pids" ]; then
    echo "释放端口 $port"
    kill $pids 2>/dev/null || true
    sleep 1
  fi
done
pkill -f "$PROJECT_DIR/node_modules/.bin/next" 2>/dev/null || true
pkill -f "$PROJECT_DIR/.next" 2>/dev/null || true

npm run db:push
if [ ! -f ".next/BUILD_ID" ]; then
  echo "首次启动需要构建一次生产版本..."
  npm run build
fi
npm run clean:cache >/dev/null 2>&1 || true

echo "正在启动看板服务..."
npm run start:dashboard &
server_pid=$!

echo "等待看板准备完成..."
for attempt in {1..60}; do
  if curl -fsS "$APP_URL" >/dev/null 2>&1; then
    echo "看板已就绪，正在打开浏览器。"
    open "$APP_URL"
    wait "$server_pid"
    exit $?
  fi
  sleep 1
done

echo "看板服务启动超时。你可以稍后手动打开 $APP_URL，或关闭窗口后重新启动。"
wait "$server_pid"
