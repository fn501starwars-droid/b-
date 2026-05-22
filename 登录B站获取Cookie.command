#!/bin/zsh

cd "/Users/centaurus/Documents/数据看板" || exit 1

if ! command -v npm >/dev/null 2>&1; then
  echo "没有找到 npm。请先安装 Node.js LTS。"
  read -r "?按回车关闭..."
  exit 1
fi

npm run db:push
npm run bilibili:login
read -r "?按回车关闭..."
