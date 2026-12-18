import 'dotenv/config';

import app from './app';

const port = Number(process.env.PORT || 5510);

app.listen(port, () => {
  console.log(`Carousel Maker API listening on http://localhost:${port}`);
});
