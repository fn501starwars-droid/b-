#!/bin/zsh

for port in 3000 3001 3010; do
  pids=$(lsof -tiTCP:$port -sTCP:LISTEN 2>/dev/null)
  if [ -n "$pids" ]; then
    echo "正在停止端口 $port 上的看板进程..."
    kill $pids 2>/dev/null || true
  fi
done
pkill -f "/Users/centaurus/Documents/数据看板/node_modules/.bin/next" 2>/dev/null || true
pkill -f "/Users/centaurus/Documents/数据看板/.next" 2>/dev/null || true
pkill -f "next dev" 2>/dev/null || true
pkill -f "next start" 2>/dev/null || true

echo "完成。可以重新双击启动看板。"
read -r "?按回车关闭..."
