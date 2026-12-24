import type { Response } from 'express';
import { buildContentDisposition } from '../file-disposition.util';

const TUR = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

export function belgeyiGonder(res: Response, { icerik, ad, bicim }: { icerik: Buffer; ad: string; bicim: keyof typeof TUR }) {
    res.setHeader('Content-Type', TUR[bicim]);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', buildContentDisposition(`${ad.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 150)}.${bicim}`, 'attachment'));
    res.status(200).send(icerik);
}
