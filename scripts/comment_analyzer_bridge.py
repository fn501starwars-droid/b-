#!/usr/bin/env python3
import json
import re
import sys
import time
import urllib.parse
from pathlib import Path

import requests


def emit(payload):
    print(json.dumps(payload, ensure_ascii=False), flush=True)


def fail(message, code=1):
    emit({"type": "error", "message": message})
    sys.exit(code)


def load_payload():
    try:
        return json.loads(sys.stdin.read())
    except Exception as exc:
        fail(f"读取输入失败: {exc}", 2)


def normalize_blocked_words(value):
    if isinstance(value, list):
        raw = "\n".join(str(item) for item in value)
    elif isinstance(value, str):
        raw = value
    else:
        raw = ""
    words = []
    seen = set()
    for word in re.split(r"[\s,，、;；|]+", raw):
        normalized = word.strip().lower()
        if not normalized or normalized in seen:
            continue
        seen.add(normalized)
        words.append(normalized)
        if len(words) >= 500:
            break
    return words


def parse_source(source, parse_bilibili_url, avid_to_bvid):
    bv_match = re.search(r"BV[0-9A-Za-z]{10}", source)
    if bv_match:
        return "video", bv_match.group(0)

    av_match = re.search(r"(?:^|/)(?:av|AV)(\d+)", source)
    if av_match:
        return "video", avid_to_bvid(int(av_match.group(1)))

    return parse_bilibili_url(source)


def safe_sex(sex):
    return sex if sex in ["男", "女", "保密"] else "保密"


def strip_location_prefix(location):
    location = (location or "").strip()
    return re.sub(r"^IP属地[:：]\s*", "", location).strip()


def extract_location(item):
    reply_control = item.get("reply_control") or {}
    member = item.get("member") or {}
    content = item.get("content") or {}
    candidates = [
        reply_control.get("location"),
        reply_control.get("location_text"),
        reply_control.get("ip_location"),
        item.get("location"),
        item.get("ip_location"),
        member.get("location"),
        member.get("ip_location"),
        content.get("location"),
    ]
    for candidate in candidates:
        location = strip_location_prefix(candidate)
        if location:
            return location
    return ""


def normalize_comment_item(item):
    location = extract_location(item)
    item.setdefault("reply_control", {})
    if location:
        item["reply_control"]["location"] = location
    return item


def browser_headers(cookie, bvid):
    return {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Origin": "https://www.bilibili.com",
        "Referer": f"https://www.bilibili.com/video/{bvid}/",
        "Cookie": cookie,
        "Sec-Fetch-Site": "same-site",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Dest": "empty",
    }


def check_login(cookie):
    response = requests.get(
        "https://api.bilibili.com/x/web-interface/nav",
        headers={
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
            "Origin": "https://www.bilibili.com",
            "Referer": "https://www.bilibili.com/",
            "Cookie": cookie,
        },
        timeout=12,
    )
    response.raise_for_status()
    payload = response.json()
    if payload.get("code") != 0:
        fail(payload.get("message") or "B站登录态检查失败", 2)
    data = payload.get("data") or {}
    if not data.get("isLogin"):
        fail("当前保存的 B站 Cookie 不是已登录账号。请双击项目里的“登录B站获取Cookie.command”，在专用浏览器窗口登录后重新分析。", 2)
    return str(data.get("uname") or data.get("mid") or "")


def fetch_browser_main_comments(oid, mode, offset, cookie, headers, sign_and_generate_url):
    pagination = json.dumps({"offset": offset or ""}, ensure_ascii=False, separators=(",", ":"))
    params = {
        "oid": oid,
        "type": "1",
        "mode": str(mode),
        "plat": "1",
        "web_location": "1315875",
        "pagination_str": pagination,
        "seek_rpid": "",
        "refresh": "0",
    }
    url = "https://api.bilibili.com/x/v2/reply/wbi/main?" + urllib.parse.urlencode(params)
    signed_url = sign_and_generate_url(url, cookie)
    response = requests.get(signed_url, headers=headers, timeout=12)
    response.raise_for_status()
    return response.json()


def get_next_offset(data):
    cursor = (data.get("data") or {}).get("cursor") or {}
    pagination = cursor.get("pagination_reply") or {}
    next_offset = pagination.get("next_offset") or ""
    return next_offset, cursor


WORD_COMMENT_INTERACTION_SNIPPET = r"""
    <script>
      (function () {
        const featureVersion = "codex-word-comment-feature-v2";
        const featureId = "codex-word-comment-panel";
        const styleId = "codex-word-comment-style";
        let wordCommentDataPromise = null;
        let hookedChart = null;

        function installWordCommentStyle() {
          if (document.getElementById(styleId)) return;
          const style = document.createElement("style");
          style.id = styleId;
          style.textContent = `
            .word-comment-panel {
              max-height: 300px;
              overflow: hidden;
              background: #ffffff;
              border-top: 1px solid #e9ecef;
              box-shadow: 0 -8px 22px rgba(44, 62, 80, 0.08);
              display: flex;
              flex-direction: column;
            }
            .word-comment-panel__header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              gap: 12px;
              padding: 12px 16px;
              border-bottom: 1px solid #edf0f2;
            }
            .word-comment-panel__title {
              font-weight: 700;
              color: #2c3e50;
              font-size: 0.95em;
            }
            .word-comment-panel__hint {
              color: #7f8c8d;
              font-size: 0.82em;
            }
            .word-comment-panel__list {
              overflow-y: auto;
              padding: 0 16px 14px 16px;
            }
            .word-comment-panel__empty {
              color: #7f8c8d;
              padding: 18px 0;
              text-align: center;
              font-size: 0.9em;
            }
            .word-comment-item {
              border-bottom: 1px solid #f1f3f5;
              padding: 11px 0;
            }
            .word-comment-item:last-child {
              border-bottom: none;
            }
            .word-comment-item__meta {
              display: flex;
              flex-wrap: wrap;
              gap: 8px;
              color: #7f8c8d;
              font-size: 0.78em;
              margin-bottom: 6px;
            }
            .word-comment-item__content {
              color: #2c3e50;
              line-height: 1.65;
              font-size: 0.9em;
              word-break: break-word;
            }
            .word-comment-item__mark {
              background: #fff3bf;
              color: #8a5a00;
              border-radius: 3px;
              padding: 0 2px;
            }
            @media (max-width: 1200px) {
              .word-comment-panel {
                max-height: 260px;
              }
            }
          `;
          document.head.appendChild(style);
        }

        function ensureWordCommentPanel() {
          let panel = document.getElementById(featureId);
          if (panel) return panel;

          const wordcloudContainer = document.querySelector(".wordcloud-container");
          if (!wordcloudContainer) return null;

          panel = document.createElement("section");
          panel.id = featureId;
          panel.className = "word-comment-panel";
          panel.innerHTML = `
            <div class="word-comment-panel__header">
              <div>
                <div class="word-comment-panel__title">点击词云中的词查看相关评论</div>
                <div class="word-comment-panel__hint">显示全部已抓取主评论中包含该词的记录。</div>
              </div>
              <div class="word-comment-panel__hint" id="codex-word-comment-count">未选择关键词</div>
            </div>
            <div class="word-comment-panel__list" id="codex-word-comment-list">
              <div class="word-comment-panel__empty">点击上方词云里的任意词，下面会显示包含该词的评论。</div>
            </div>
          `;
          wordcloudContainer.insertAdjacentElement("afterend", panel);
          return panel;
        }

        function escapeHtml(value) {
          return String(value || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
        }

        function escapeRegExp(value) {
          return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        }

        function highlightWord(content, word) {
          const safeContent = escapeHtml(content || "无内容");
          if (!word) return safeContent;
          const pattern = new RegExp(escapeRegExp(word), "gi");
          return safeContent.replace(pattern, (match) => `<mark class="word-comment-item__mark">${match}</mark>`);
        }

        function getWordCommentDataUrl() {
          const path = window.location.pathname.replace(/_wordcloud\.html$/i, "_wordcloud_data.json");
          return path + window.location.search;
        }

        async function getWordCommentSource() {
          if (!wordCommentDataPromise) {
            wordCommentDataPromise = fetch(getWordCommentDataUrl(), { cache: "no-store" })
              .then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json();
              })
              .then((data) => Array.isArray(data.comments) ? data.comments : []);
          }
          return wordCommentDataPromise;
        }

        function commentMatchesWord(comment, word) {
          if (!comment || !word) return false;
          const tokens = Array.isArray(comment.tokens) ? comment.tokens : [];
          if (tokens.some((token) => String(token).toLowerCase() === String(word).toLowerCase())) return true;
          return String(comment.content || "").toLowerCase().includes(String(word).toLowerCase());
        }

        function formatWordCommentTimestamp(timestamp) {
          if (!timestamp) return "未知时间";
          try {
            return new Date(Number(timestamp) * 1000).toLocaleString("zh-CN", {
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            });
          } catch (error) {
            return "未知时间";
          }
        }

        async function renderWordCommentsForSelection(word) {
          installWordCommentStyle();
          const panel = ensureWordCommentPanel();
          if (!panel) return;

          const list = document.getElementById("codex-word-comment-list");
          const count = document.getElementById("codex-word-comment-count");
          count.textContent = `正在查找“${word}”`;
          list.innerHTML = `<div class="word-comment-panel__empty">正在读取相关评论...</div>`;

          const source = await getWordCommentSource();
          const matches = source
            .filter((comment) => commentMatchesWord(comment, word))
            .sort((a, b) => (parseInt(b.like) || 0) - (parseInt(a.like) || 0));

          count.textContent = `“${word}” 相关 ${matches.length.toLocaleString()} 条`;

          if (matches.length === 0) {
            list.innerHTML = `<div class="word-comment-panel__empty">当前筛选条件下没有包含“${escapeHtml(word)}”的评论。</div>`;
            return;
          }

          list.innerHTML = matches
            .slice(0, 80)
            .map((comment, index) => {
              const timeText = formatWordCommentTimestamp(comment.ctime);
              const location = escapeHtml(comment.location || "未知");
              const sex = escapeHtml(comment.sex || "保密");
              const level = escapeHtml(comment.level ?? 0);
              const likes = (parseInt(comment.like) || 0).toLocaleString();
              return `
                <article class="word-comment-item">
                  <div class="word-comment-item__meta">
                    <span>#${index + 1}</span>
                    <span>${location}</span>
                    <span>${sex}</span>
                    <span>Lv${level}</span>
                    <span>${likes} 赞</span>
                    <span>${escapeHtml(timeText)}</span>
                  </div>
                  <div class="word-comment-item__content">${highlightWord(comment.content, word)}</div>
                </article>
              `;
            })
            .join("");

          panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }

        function hookWordcloudClick() {
          try {
            const dom = document.getElementById("wordcloud");
            const chart = window.echarts && dom ? echarts.getInstanceByDom(dom) : null;
            if (!chart || chart === hookedChart) return;
            if (hookedChart) hookedChart.off("click");
            hookedChart = chart;
            chart.on("click", function (params) {
              if (!params || !params.name) return;
              renderWordCommentsForSelection(params.name);
            });
          } catch (error) {
            console.warn("词云点击绑定失败:", error);
          }
        }

        installWordCommentStyle();
        ensureWordCommentPanel();
        window.renderWordCommentsForSelection = renderWordCommentsForSelection;
        window.codexWordCommentFeature = featureVersion;

        if (typeof generateWordcloud === "function") {
          const originalGenerateWordcloud = generateWordcloud;
          generateWordcloud = function () {
            const result = originalGenerateWordcloud.apply(this, arguments);
            setTimeout(hookWordcloudClick, 200);
            setTimeout(hookWordcloudClick, 800);
            return result;
          };
        }

        document.addEventListener("DOMContentLoaded", function () {
          installWordCommentStyle();
          ensureWordCommentPanel();
          setTimeout(hookWordcloudClick, 500);
          setTimeout(hookWordcloudClick, 1500);
        });
      })();
    </script>
"""


def enhance_wordcloud_html(wordcloud_html_path):
    try:
        html = wordcloud_html_path.read_text(encoding="utf-8")
        if "codex-word-comment-feature-v2" in html:
            return
        html = re.sub(
            r"\n\s*<script>\s*\(function \(\) \{\s*const featureId = \"codex-word-comment-panel\";[\s\S]*?</script>\s*",
            "\n",
            html,
            count=1,
        )
        if "</body>" not in html:
            return
        html = html.replace("</body>", WORD_COMMENT_INTERACTION_SNIPPET + "\n  </body>", 1)
        wordcloud_html_path.write_text(html, encoding="utf-8")
    except Exception as exc:
        emit({"type": "log", "message": f"词云评论交互增强失败: {exc}"})


def apply_blocked_words_to_wordcloud_data(wordcloud_data_path, blocked_words):
    if not blocked_words:
        return 0
    blocked = set(blocked_words)
    try:
        data = json.loads(wordcloud_data_path.read_text(encoding="utf-8"))
        removed = 0
        for comment in data.get("comments") or []:
            tokens = comment.get("tokens")
            if not isinstance(tokens, list):
                continue
            next_tokens = []
            for token in tokens:
                if str(token).strip().lower() in blocked:
                    removed += 1
                else:
                    next_tokens.append(token)
            comment["tokens"] = next_tokens

        stopwords = data.get("stopwords")
        if isinstance(stopwords, list):
            data["stopwords"] = sorted(set([str(item) for item in stopwords] + blocked_words))
        else:
            data["stopwords"] = blocked_words
        data["blocked_words"] = blocked_words
        wordcloud_data_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        return removed
    except Exception as exc:
        emit({"type": "log", "message": f"词云屏蔽词应用失败: {exc}"})
        return 0


def main():
    payload = load_payload()
    analyzer_path = Path(payload.get("analyzerPath") or "/Users/centaurus/Downloads/bilibili-comment-analyzer-1.1.0")
    output_dir = Path(payload.get("outputDir") or "")
    cookie = payload.get("cookie") or ""
    source = payload.get("source") or payload.get("bvid") or ""
    limit = max(1, min(int(payload.get("limit") or 1000), 10000))
    blocked_words = normalize_blocked_words(payload.get("blockedWords"))
    order_map = {"time": 0, "like": 1, "reply": 2}
    order = order_map.get(payload.get("sortOrder"), 1)

    if not analyzer_path.exists():
        fail(f"评论分析项目不存在: {analyzer_path}", 2)
    if not output_dir:
        fail("缺少产物输出目录", 2)
    if not cookie:
        fail("评论分析需要 Cookie", 2)
    if not source:
        fail("缺少视频链接或 BV 号", 2)

    sys.path.insert(0, str(analyzer_path))
    emit({
        "type": "environment",
        "phase": "environment",
        "pythonVersion": sys.version.split()[0],
        "analyzerPath": str(analyzer_path),
        "message": f"Python {sys.version.split()[0]}，正在加载原项目依赖..."
    })
    if blocked_words:
        emit({"type": "log", "message": f"本次词云屏蔽词 {len(blocked_words)} 个：{', '.join(blocked_words[:20])}"})

    try:
        from api.bilibili_api import BilibiliAPI, parse_bilibili_url
        from api.crypto import avid_to_bvid, sign_and_generate_url
        from models.comment import Comment, Stat
        from store.csv_analyzer import normalize_location
        from store.csv_exporter import save_to_csv
        from store.geo_exporter import write_geojson
        from store.wordcloud_exporter import generate_wordcloud_from_csv
    except Exception as exc:
        fail(f"加载原项目依赖失败: {exc}", 2)

    output_dir.mkdir(parents=True, exist_ok=True)
    api = BilibiliAPI(cookie)

    try:
        login_name = check_login(cookie)
        emit({
            "type": "phase",
            "phase": "environment",
            "message": f"已确认 B站登录态有效{f'：{login_name}' if login_name else ''}"
        })

        content_type, identifier = parse_source(source, parse_bilibili_url, avid_to_bvid)
        emit({"type": "phase", "phase": "identify", "message": f"正在识别评论区：{identifier}"})
        content_info = api.fetch_content_info(identifier, content_type)
        if content_info.get("code") != 0:
            fail(content_info.get("message") or "获取视频信息失败")

        data = content_info.get("data") or {}
        oid = str(data.get("aid") or "")
        title = data.get("title") or identifier
        bvid = data.get("bvid") or (identifier if identifier.startswith("BV") else "")
        if not oid:
            fail("未获取到评论区 ID")

        content_info_path = output_dir / "content_info.json"
        content_info_path.write_text(json.dumps(content_info, ensure_ascii=False, indent=2), encoding="utf-8")
        emit({
            "type": "artifact",
            "phase": "identify",
            "contentInfoPath": str(content_info_path),
            "message": f"已识别：{title}"
        })

        emit({"type": "phase", "phase": "fetch_count", "message": "正在读取评论总数..."})
        total = api.fetch_comment_count(oid) or int((data.get("stat") or {}).get("reply") or 0)
        emit({
            "type": "progress",
            "phase": "fetching",
            "fetchedCount": 0,
            "totalCount": total,
            "message": f"评论区约 {total} 条，开始抓取主评论..."
        })

        comments = []
        seen = set()
        stat_map = {}
        max_retries = 2
        sort_order = payload.get("sortOrder")
        primary_wbi_mode = 2 if sort_order == "time" else 3
        wbi_modes = [primary_wbi_mode] + [mode for mode in [2, 3] if mode != primary_wbi_mode]
        headers = browser_headers(cookie, bvid or identifier)
        limited_message = ""

        def add_comment(item):
            if len(comments) >= limit:
                return False
            item = normalize_comment_item(item)
            rpid = str(item.get("rpid") or item.get("rpid_str") or "")
            if not rpid or rpid in seen:
                return False
            comment = Comment.from_api_response(item)
            comment.bvid = bvid or identifier
            comment.sex = safe_sex(comment.sex)
            comment.location = extract_location(item) or comment.location
            seen.add(rpid)
            comments.append(comment)

            location = normalize_location(comment.location or "未知")
            user_id = str(comment.mid)
            level = max(0, min(int(comment.current_level or 0), 6))
            if location in stat_map:
                stat = stat_map[location]
            else:
                stat = Stat(name=location, location=0, like=0)
                stat_map[location] = stat
            stat.location += 1
            stat.like += int(comment.like or 0)
            stat.level[level] += 1
            stat.users.add(user_id)
            stat.update_user_sex(user_id, comment.sex)
            return True

        def process_root_replies(replies, top_replies):
            for reply in list(replies) + list(top_replies):
                add_comment(reply)
                if len(comments) >= limit:
                    break

        for mode_index, wbi_mode in enumerate(wbi_modes):
            if len(comments) >= limit:
                break
            page = 0
            offset = ""
            emit({
                "type": "progress",
                "phase": "fetching",
                "fetchedCount": len(comments),
                "totalCount": total,
                "message": f"正在模拟网页评论区请求，模式 {wbi_mode}..."
            })
            while len(comments) < limit:
                page += 1
                retry = 0
                replies = []
                top_replies = []
                cmt_info = {}
                used_fallback = False
                while retry < max_retries:
                    try:
                        cmt_info = fetch_browser_main_comments(oid, wbi_mode, offset, cookie, headers, sign_and_generate_url)
                    except Exception as exc:
                        cmt_info = {"code": -1, "message": str(exc), "data": {"replies": []}}

                    if cmt_info.get("code") != 0 and mode_index == 0:
                        used_fallback = True
                        cmt_info = api.fetch_comments(oid, page, order, offset)

                    if cmt_info.get("code") == 0:
                        replies = (cmt_info.get("data") or {}).get("replies") or []
                        top_replies = (cmt_info.get("data") or {}).get("top_replies") or []
                        if replies or top_replies:
                            break

                    retry += 1
                    emit({
                        "type": "progress",
                        "phase": "fetching",
                        "fetchedCount": len(comments),
                        "totalCount": total,
                        "message": f"主评论第 {page} 页没有新数据，正在重试 {retry}/{max_retries}"
                    })
                    if retry < max_retries:
                        time.sleep(2)

                if not replies and not top_replies:
                    break

                process_root_replies(replies, top_replies)
                next_offset, cursor = get_next_offset(cmt_info)
                emit({
                    "type": "progress",
                    "phase": "fetching",
                    "fetchedCount": len(comments),
                    "totalCount": total,
                    "message": f"已读取 {len(comments)} 条主评论"
                })

                if len(comments) >= limit:
                    break
                if used_fallback:
                    if cursor.get("is_end") or page >= 100:
                        break
                    time.sleep(0.8)
                    continue
                if not next_offset:
                    visible_total = len(comments)
                    if total > visible_total and visible_total < limit:
                        limited_message = f"B站当前登录网页接口只返回 {visible_total} 条主评论；公开视频统计约 {total} 条包含主评论和回复数，不代表当前接口可分页获取的主评论数。"
                    break
                if next_offset == offset or cursor.get("is_end"):
                    break
                offset = next_offset
                time.sleep(0.8)

        if len(comments) < limit and not limited_message and total > len(comments):
            limited_message = f"B站当前登录网页接口没有继续返回分页游标，共保存 {len(comments)} 条主评论；网页登录不会额外暴露隐藏评论。"

        if not comments:
            fail("没有抓取到可保存的主评论")

        emit({
            "type": "phase",
            "phase": "saving_csv",
            "fetchedCount": len(comments),
            "totalCount": total,
            "message": "正在按原项目格式保存 CSV..."
        })
        save_to_csv(identifier, comments, str(output_dir), title, True)
        csv_path = output_dir / f"{identifier}.csv"
        if not csv_path.exists():
            fail("原项目 CSV 未生成")
        emit({
            "type": "artifact",
            "phase": "saving_csv",
            "csvPath": str(csv_path),
            "fetchedCount": len(comments),
            "totalCount": total,
            "message": f"CSV 已生成：{csv_path.name}"
        })

        emit({"type": "phase", "phase": "generating_map", "message": "正在生成原项目地区热力地图..."})
        write_geojson(stat_map, identifier, str(output_dir), title)
        map_html_path = output_dir / f"{identifier}.html"
        geojson_path = output_dir / f"{identifier}.geojson"
        if not map_html_path.exists() or not geojson_path.exists():
            fail("原项目地图产物未生成")
        emit({
            "type": "artifact",
            "phase": "generating_map",
            "mapHtmlPath": str(map_html_path),
            "message": f"地图已生成：{map_html_path.name}"
        })

        emit({"type": "phase", "phase": "generating_wordcloud", "message": "正在生成原项目词云页面..."})
        if not generate_wordcloud_from_csv(str(csv_path), str(output_dir)):
            fail("原项目词云生成失败，请检查 spacy-pkuseg 和停用词/模板资源")
        wordcloud_html_path = output_dir / f"{identifier}_wordcloud.html"
        wordcloud_data_path = output_dir / f"{identifier}_wordcloud_data.json"
        if not wordcloud_html_path.exists() or not wordcloud_data_path.exists():
            fail("原项目词云产物未生成")
        removed_tokens = apply_blocked_words_to_wordcloud_data(wordcloud_data_path, blocked_words)
        if blocked_words:
            emit({"type": "log", "message": f"已从词云数据中过滤 {removed_tokens} 个屏蔽词 token"})
        enhance_wordcloud_html(wordcloud_html_path)

        location_message = ""
        if not any(strip_location_prefix(comment.location) and strip_location_prefix(comment.location) != "未知" for comment in comments):
            location_message = "本次 B站评论响应没有返回 IP 属地，地区统计会显示为未知。"
        result_message = f"分析完成：与原项目同源抓取并生成产物，共保存 {len(comments)} 条主评论。"
        if limited_message:
            result_message += f" {limited_message}"
        if location_message:
            result_message += f" {location_message}"

        emit({
            "type": "result",
            "phase": "completed",
            "totalCount": total,
            "fetchedCount": len(comments),
            "contentInfoPath": str(content_info_path),
            "csvPath": str(csv_path),
            "mapHtmlPath": str(map_html_path),
            "wordcloudHtmlPath": str(wordcloud_html_path),
            "geojsonPath": str(geojson_path),
            "wordcloudDataPath": str(wordcloud_data_path),
            "pythonVersion": sys.version.split()[0],
            "analyzerPath": str(analyzer_path),
            "message": result_message
        })
    except SystemExit:
        raise
    except Exception as exc:
        fail(f"评论抓取或产物生成失败: {exc}")


if __name__ == "__main__":
    main()
