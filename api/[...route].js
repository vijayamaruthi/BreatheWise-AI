import { handleApi } from '../src/server/api.js';

export default async function handler(req, res) {
  const response = await handleApi({ method: req.method, url: req.url, headers: req.headers, body: req.body });
  res.statusCode = response.status;
  for (const [name, value] of Object.entries(response.headers)) res.setHeader(name, value);
  res.end(JSON.stringify(response.body));
}
