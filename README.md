# Billdesk

Billdesk reads a photo of a Pakistani electricity bill, checks the sums and drafts the reply to the customer, in English and Urdu. It reads K-Electric, LESCO and IESCO bills.

**Try it: [billdesk-pink.vercel.app](https://billdesk-pink.vercel.app/)**. The sample bills open without a key.

**[Watch the demo](demo/demo.mp4)** (2 minutes, captions and quiet music)

![Open a bill and the reply is already written](docs/reply.webp)

![Billdesk asks a person to confirm a figure that is hard to read](docs/check.webp)

![Replies come in English and Urdu](docs/urdu.webp)

![Use a Claude, Gemini or OpenAI key](docs/connect.webp)

## Start it

You need Node.js 22.

```bash
cd source
npm ci
npm start
```

Open http://localhost:3000 and choose **Try sample bills**. Those open without a key. To read your own bills, choose **Connect AI** and add a Claude, Gemini or OpenAI key.

[source/README.md](source/README.md) covers making the results files, how AI is used, the design decisions and the known limits.

| Folder | What is in it |
| --- | --- |
| `source/` | The app, its tests and `.env.example` |
| `output/` | `level1.csv` and `level2.csv`, written here by `npm run results` |
| `demo/` | `demo.mp4`, the app reading three of the test bills. Waiting time is sped up, and marked where it is |
| `trajectory/` | The AI history and prompts |
| `docs/` | The pictures above, made with invented bills |
