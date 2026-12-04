import { createApp } from './app';

const port = Number(process.env.PORT ?? 4000);
const app = createApp();

app.listen(port, () => {
  console.log(`FinCore REST API server listening on http://localhost:${port}`);
});
