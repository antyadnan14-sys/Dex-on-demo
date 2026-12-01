import {
  type ApiRequest,
  type ApiResponse,
  handleApiError,
  handleCorsPreflight,
  readJsonBody,
  sendJson,
} from './_lib/http';
import { getStore } from './_lib/store';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (handleCorsPreflight(req, res)) return;

  try {
    const store = await getStore();

    if (req.method === 'GET') {
      const announcements = await store.getAnnouncements();
      sendJson(res, 200, { announcements });
      return;
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const titleEn = String(body?.titleEn || '').trim();
      const titleHa = String(body?.titleHa || titleEn).trim();
      const contentEn = String(body?.contentEn || '').trim();
      const contentHa = String(body?.contentHa || contentEn).trim();
      if (!titleEn || !contentEn) {
        sendJson(res, 400, { error: 'Title and content are required.' });
        return;
      }

      const id = 'ann_' + Date.now();
      const date = new Date().toISOString().split('T')[0];
      const announcement = await store.addAnnouncement({
        id,
        title: titleEn,
        titleHa,
        content: contentEn,
        contentHa,
        date,
      });

      sendJson(res, 201, { announcement });
      return;
    }

    sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    handleApiError(res, err, 'Failed to handle announcements.');
  }
}
