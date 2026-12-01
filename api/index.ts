import type { ApiRequest, ApiResponse } from '../lib/backend/http.js';
import { dispatchApiRequest } from '../lib/backend/router.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  await dispatchApiRequest(req, res);
}
