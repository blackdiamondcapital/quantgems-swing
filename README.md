# QuantGems® 波段起漲引擎

獨立衛星站，正式網域：**https://swing.quantgems.com/**

依 ChatGPT 規格 V1.0：盤後日線、100 分評分、預設 80 分以上、強制排除已大漲標的。指標沿用主站多空線、ORC、小不點 DIF，不另寫公式。

## 本地

```bash
npm install
cp .env.example .env
# 主站 API 需已啟動（預設 http://127.0.0.1:3002）
npm run dev
```

瀏覽器開 http://localhost:5190 。Google 登入與主站同一套 OAuth。

## 上線

1. Vercel 綁此資料夾，環境變數：
   - `VITE_SITE_URL=https://swing.quantgems.com`
   - `VITE_BACKEND_URL=https://taiwan-stock-returns-quantgems-vue-vercel.onrender.com`
2. Cloudflare DNS：`swing` CNAME 到 Vercel（或 A `76.76.21.21`），先 DNS only
3. 主站後端已白名單 `https://swing.quantgems.com` 與 `http://localhost:5190`

掃描 API 掛在主站 `GET /api/swing-engine`（需 Pro／試用 Pro，計入技術選股用量）。
