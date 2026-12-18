import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import {
    AlignmentType,
    BorderStyle,
    Document,
    Footer,
    Header,
    ImageRun,
    Packer,
    PageNumber,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    VerticalAlign,
    WidthType,
} from 'docx';
import { ORG } from '../common/org-config';

export interface PartialCopyDocxParams {
    mode: 'TOPLU' | 'BOLUM' | 'BIRIM';
    targetUnitName?: string;
    turevNo: string;
    baseReportCode: string;
    sections: any[];
    findings: any[];
    signatories: {
        preparerName: string;
        preparerTitle: string;
        supervisorName: string;
        supervisorTitle: string;
        headName: string;
        headTitle: string;
    };
}

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const THIN_NEUTRAL_BORDER = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
const GREEN_ACCENT_BORDER = { style: BorderStyle.SINGLE, size: 18, color: '0A7A4B' };

@Injectable()
export class WordReportService {
    private readonly logger = new Logger(WordReportService.name);
    private readonly assetsDir = path.join(process.cwd(), 'uploads', 'assets');
    private readonly logoPath = path.join(this.assetsDir, 'logo.png');

    private loadLogoAsset(): { data: Buffer; type: 'png' | 'jpg'; headerW: number; headerH: number; coverW: number; coverH: number } | null {
        try {
            if (!fs.existsSync(this.logoPath)) return null;
            const buf = fs.readFileSync(this.logoPath);
            if (!buf || buf.length < 16) return null;

            const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
            const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
            if (!isJpeg && !isPng) return null;

            let ratio = 4.15;
            if (isPng && buf.length >= 24) {
                const w = buf.readUInt32BE(16);
                const h = buf.readUInt32BE(20);
                if (w > 0 && h > 0) ratio = w / h;
            } else if (isJpeg) {
                let i = 2;
                while (i + 8 < buf.length) {
                    const marker = buf.readUInt16BE(i);
                    i += 2;
                    if (marker === 0xffc0 || marker === 0xffc2) {
                        const h = buf.readUInt16BE(i + 3);
                        const w = buf.readUInt16BE(i + 5);
                        if (w > 0 && h > 0) ratio = w / h;
                        break;
                    }
                    const segLen = buf.readUInt16BE(i);
                    if (segLen < 2) break;
                    i += segLen;
                }
            }

            const headerW = 108;
            const headerH = Math.max(20, Math.round(headerW / ratio));
            const coverW = 135;
            const coverH = Math.max(26, Math.round(coverW / ratio));

            return {
                data: buf,
                type: isJpeg ? 'jpg' : 'png',
                headerW,
                headerH,
                coverW,
                coverH,
            };
        } catch (err) {
            this.logger.warn('Kurumsal logo Word şablonuna yüklenemedi, metin başlığı kullanılacak.');
            return null;
        }
    }

    /**
     * PdfReportService ile aynı sade kurumsal tasarımda düzenlenebilir DOCX belgesi üretir.
     */
    async buildPartialCopyDocx(params: PartialCopyDocxParams): Promise<Buffer> {
        const logo = this.loadLogoAsset();
        const docTitle = `Kısmi Rapor Nüshası (${params.turevNo})`;
        const companyUpper = ORG.companyFullName.toLocaleUpperCase('tr-TR');
        const deptUpper = ORG.departmentName.toLocaleUpperCase('tr-TR');

        const headerTable = new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
                top: NO_BORDER,
                left: NO_BORDER,
                right: NO_BORDER,
                insideHorizontal: NO_BORDER,
                insideVertical: NO_BORDER,
                bottom: THIN_NEUTRAL_BORDER,
            },
            rows: [
                new TableRow({
                    children: [
                        new TableCell({
                            width: { size: 36, type: WidthType.PERCENTAGE },
                            verticalAlign: VerticalAlign.CENTER,
                            borders: { top: NO_BORDER, left: NO_BORDER, right: NO_BORDER, bottom: THIN_NEUTRAL_BORDER },
                            margins: { bottom: 80 },
                            children: [
                                new Paragraph({
                                    alignment: AlignmentType.LEFT,
                                    spacing: { before: 0, after: 0 },
                                    children: logo
                                        ? [
                                            new ImageRun({
                                                data: logo.data,
                                                transformation: { width: logo.headerW, height: logo.headerH },
                                                type: logo.type,
                                            }),
                                        ]
                                        : [
                                            new TextRun({ text: ORG.companyName, bold: true, size: 18, color: '064F31', font: 'Arial' }),
                                        ],
                                }),
                            ],
                        }),
                        new TableCell({
                            width: { size: 64, type: WidthType.PERCENTAGE },
                            verticalAlign: VerticalAlign.CENTER,
                            borders: { top: NO_BORDER, left: NO_BORDER, right: NO_BORDER, bottom: THIN_NEUTRAL_BORDER },
                            margins: { bottom: 80 },
                            children: [
                                new Paragraph({
                                    alignment: AlignmentType.RIGHT,
                                    spacing: { before: 0, after: 20 },
                                    children: [
                                        new TextRun({ text: companyUpper, bold: true, size: 16, color: '111827', font: 'Arial' }),
                                    ],
                                }),
                                new Paragraph({
                                    alignment: AlignmentType.RIGHT,
                                    spacing: { before: 0, after: 0 },
                                    children: [
                                        new TextRun({ text: `${deptUpper}  |  ${docTitle}`, size: 15, color: '4B5563', font: 'Arial' }),
                                    ],
                                }),
                            ],
                        }),
                    ],
                }),
            ],
        });

        const footerTable = new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
                top: THIN_NEUTRAL_BORDER,
                left: NO_BORDER,
                right: NO_BORDER,
                bottom: NO_BORDER,
                insideHorizontal: NO_BORDER,
                insideVertical: NO_BORDER,
            },
            rows: [
                new TableRow({
                    children: [
                        new TableCell({
                            width: { size: 28, type: WidthType.PERCENTAGE },
                            borders: { top: THIN_NEUTRAL_BORDER, left: NO_BORDER, right: NO_BORDER, bottom: NO_BORDER },
                            margins: { top: 80 },
                            children: [
                                new Paragraph({
                                    alignment: AlignmentType.LEFT,
                                    spacing: { before: 0, after: 0 },
                                    children: [new TextRun({ text: ORG.confidentiality, size: 15, color: '718096', font: 'Arial' })],
                                }),
                            ],
                        }),
                        new TableCell({
                            width: { size: 52, type: WidthType.PERCENTAGE },
                            borders: { top: THIN_NEUTRAL_BORDER, left: NO_BORDER, right: NO_BORDER, bottom: NO_BORDER },
                            margins: { top: 80 },
                            children: [
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    spacing: { before: 0, after: 0 },
                                    children: [new TextRun({ text: `${ORG.companyFullName} — ${ORG.departmentName}`, size: 15, color: '718096', font: 'Arial' })],
                                }),
                            ],
                        }),
                        new TableCell({
                            width: { size: 20, type: WidthType.PERCENTAGE },
                            borders: { top: THIN_NEUTRAL_BORDER, left: NO_BORDER, right: NO_BORDER, bottom: NO_BORDER },
                            margins: { top: 80 },
                            children: [
                                new Paragraph({
                                    alignment: AlignmentType.RIGHT,
                                    spacing: { before: 0, after: 0 },
                                    children: [
                                        new TextRun({ text: 'Sayfa ', bold: true, size: 15, color: '4A5568', font: 'Arial' }),
                                        new TextRun({ children: [PageNumber.CURRENT], bold: true, size: 15, color: '4A5568', font: 'Arial' }),
                                        new TextRun({ text: ' / ', bold: true, size: 15, color: '4A5568', font: 'Arial' }),
                                        new TextRun({ children: [PageNumber.TOTAL_PAGES], bold: true, size: 15, color: '4A5568', font: 'Arial' }),
                                    ],
                                }),
                            ],
                        }),
                    ],
                }),
            ],
        });

        const bodyChildren: (Paragraph | Table)[] = [];

        if (logo) {
            bodyChildren.push(
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 40, after: 140 },
                    children: [
                        new ImageRun({
                            data: logo.data,
                            transformation: { width: logo.coverW, height: logo.coverH },
                            type: logo.type,
                        }),
                    ],
                }),
            );
        }

        bodyChildren.push(
            new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40 },
                children: [new TextRun({ text: companyUpper, bold: true, size: 26, color: '0A7A4B', font: 'Arial' })],
            }),
            new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 100 },
                children: [new TextRun({ text: deptUpper, size: 22, color: '4A5568', font: 'Arial' })],
            }),
            new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: params.mode !== 'TOPLU' ? 60 : 180 },
                children: [new TextRun({ text: 'DENETİM VE İNCELEME RAPORU', bold: true, size: 30, color: '064F31', font: 'Arial' })],
            }),
        );

        if (params.mode !== 'TOPLU') {
            bodyChildren.push(
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 180 },
                    children: [
                        new TextRun({
                            text: `[ KISMİ RAPOR TEBLİĞ NÜSHASI — ${params.targetUnitName || params.mode} ]`,
                            bold: true,
                            size: 20,
                            color: '0A7A4B',
                            font: 'Arial',
                        }),
                    ],
                }),
            );
        }

        // Künye Tablosu (#F8FAFC / #CBD5E1)
        const metaRows: [string, string][] = [
            ['Rapor Nüsha No:', params.turevNo],
            ['Ana Rapor Referansı:', params.baseReportCode],
            ['Tebliğ Tarihi:', new Date().toLocaleDateString('tr-TR')],
        ];
        bodyChildren.push(
            new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                    top: THIN_NEUTRAL_BORDER,
                    bottom: THIN_NEUTRAL_BORDER,
                    left: THIN_NEUTRAL_BORDER,
                    right: THIN_NEUTRAL_BORDER,
                    insideHorizontal: THIN_NEUTRAL_BORDER,
                    insideVertical: NO_BORDER,
                },
                rows: metaRows.map(([label, val]) =>
                    new TableRow({
                        children: [
                            new TableCell({
                                width: { size: 32, type: WidthType.PERCENTAGE },
                                shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
                                margins: { top: 80, bottom: 80, left: 140, right: 100 },
                                borders: { top: THIN_NEUTRAL_BORDER, bottom: THIN_NEUTRAL_BORDER, left: THIN_NEUTRAL_BORDER, right: NO_BORDER },
                                children: [
                                    new Paragraph({
                                        spacing: { before: 0, after: 0 },
                                        children: [new TextRun({ text: label, bold: true, size: 20, color: '4A5568', font: 'Arial' })],
                                    }),
                                ],
                            }),
                            new TableCell({
                                width: { size: 68, type: WidthType.PERCENTAGE },
                                shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
                                margins: { top: 80, bottom: 80, left: 100, right: 140 },
                                borders: { top: THIN_NEUTRAL_BORDER, bottom: THIN_NEUTRAL_BORDER, left: NO_BORDER, right: THIN_NEUTRAL_BORDER },
                                children: [
                                    new Paragraph({
                                        spacing: { before: 0, after: 0 },
                                        children: [new TextRun({ text: val || '-', size: 20, color: '1E293B', font: 'Arial' })],
                                    }),
                                ],
                            }),
                        ],
                    }),
                ),
            }),
            new Paragraph({ spacing: { before: 0, after: 160 }, children: [] }),
        );

        // Bölümler
        params.sections.forEach((sec) => {
            bodyChildren.push(
                this.buildSectionHeadingParagraph(`${sec.numara || ''} ${(sec.baslik || '').toLocaleUpperCase('tr-TR')}`.trim()),
            );
            const contentLines = String(sec.icerik || '-').split(/\r?\n/);
            contentLines.forEach((line, idx) => {
                bodyChildren.push(
                    new Paragraph({
                        alignment: AlignmentType.BOTH,
                        spacing: { before: 0, after: idx === contentLines.length - 1 ? 140 : 60, line: 276 },
                        children: [new TextRun({ text: line || ' ', size: 20, color: '1E293B', font: 'Arial' })],
                    }),
                );
            });
        });

        // Tespit ve Bulgular
        if (params.findings.length > 0) {
            bodyChildren.push(this.buildSectionHeadingParagraph('TESPİT VE BULGULAR'));
            params.findings.forEach((f) => {
                const detailParagraphs: Paragraph[] = [
                    new Paragraph({
                        alignment: AlignmentType.BOTH,
                        spacing: { before: 0, after: f.oneri ? 80 : 0, line: 276 },
                        children: [
                            new TextRun({ text: 'Tespit: ', bold: true, size: 20, color: '1E293B', font: 'Arial' }),
                            new TextRun({ text: f.tespit || '-', size: 20, color: '1E293B', font: 'Arial' }),
                        ],
                    }),
                ];
                if (f.oneri) {
                    detailParagraphs.push(
                        new Paragraph({
                            alignment: AlignmentType.BOTH,
                            spacing: { before: 0, after: 0, line: 276 },
                            children: [
                                new TextRun({ text: 'Öneri / Aksiyon: ', bold: true, size: 20, color: '0A7A4B', font: 'Arial' }),
                                new TextRun({ text: f.oneri, size: 20, color: '1E293B', font: 'Arial' }),
                            ],
                        }),
                    );
                }

                bodyChildren.push(
                    new Table({
                        width: { size: 100, type: WidthType.PERCENTAGE },
                        borders: {
                            top: THIN_NEUTRAL_BORDER,
                            bottom: THIN_NEUTRAL_BORDER,
                            left: THIN_NEUTRAL_BORDER,
                            right: THIN_NEUTRAL_BORDER,
                            insideHorizontal: THIN_NEUTRAL_BORDER,
                            insideVertical: THIN_NEUTRAL_BORDER,
                        },
                        rows: [
                            new TableRow({
                                children: [
                                    new TableCell({
                                        shading: { type: ShadingType.CLEAR, fill: 'E6F4EE' },
                                        margins: { top: 80, bottom: 80, left: 140, right: 140 },
                                        children: [
                                            new Paragraph({
                                                spacing: { before: 0, after: 0 },
                                                children: [
                                                    new TextRun({
                                                        text: `Bulgu Kodu: ${f.bulguNo || '-'}  |  Önem Düzeyi: ${f.onemDuzeyi || '-'}`,
                                                        bold: true,
                                                        size: 20,
                                                        color: '064F31',
                                                        font: 'Arial',
                                                    }),
                                                ],
                                            }),
                                        ],
                                    }),
                                ],
                            }),
                            new TableRow({
                                children: [
                                    new TableCell({
                                        shading: { type: ShadingType.CLEAR, fill: 'FFFFFF' },
                                        margins: { top: 100, bottom: 100, left: 140, right: 140 },
                                        children: detailParagraphs,
                                    }),
                                ],
                            }),
                        ],
                    }),
                    new Paragraph({ spacing: { before: 0, after: 120 }, children: [] }),
                );
            });
        }

        // İmza Bloğu (3 Sütunlu Çerçeveli Tablo)
        const sigCols = [
            { role: 'HAZIRLAYAN', name: params.signatories.preparerName, title: params.signatories.preparerTitle },
            { role: 'GÖZETİM SORUMLUSU', name: params.signatories.supervisorName, title: params.signatories.supervisorTitle },
            { role: 'ONAYLAYAN', name: params.signatories.headName, title: params.signatories.headTitle },
        ];
        bodyChildren.push(
            new Paragraph({ spacing: { before: 120, after: 60 }, children: [] }),
            new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                    top: THIN_NEUTRAL_BORDER,
                    bottom: THIN_NEUTRAL_BORDER,
                    left: THIN_NEUTRAL_BORDER,
                    right: THIN_NEUTRAL_BORDER,
                    insideHorizontal: THIN_NEUTRAL_BORDER,
                    insideVertical: THIN_NEUTRAL_BORDER,
                },
                rows: [
                    new TableRow({
                        children: sigCols.map((c) =>
                            new TableCell({
                                width: { size: 33.33, type: WidthType.PERCENTAGE },
                                shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
                                margins: { top: 120, bottom: 140, left: 100, right: 100 },
                                children: [
                                    new Paragraph({
                                        alignment: AlignmentType.CENTER,
                                        spacing: { before: 0, after: 80 },
                                        children: [new TextRun({ text: c.role, bold: true, size: 18, color: '0A7A4B', font: 'Arial' })],
                                    }),
                                    new Paragraph({
                                        alignment: AlignmentType.CENTER,
                                        spacing: { before: 0, after: 40 },
                                        children: [new TextRun({ text: c.name || '-', bold: true, size: 20, color: '1E293B', font: 'Arial' })],
                                    }),
                                    new Paragraph({
                                        alignment: AlignmentType.CENTER,
                                        spacing: { before: 0, after: 0 },
                                        children: [new TextRun({ text: c.title || '-', size: 18, color: '4A5568', font: 'Arial' })],
                                    }),
                                ],
                            }),
                        ),
                    }),
                ],
            }),
        );

        const doc = new Document({
            creator: `${ORG.platformName}`,
            title: docTitle,
            description: `${ORG.companyFullName} — ${ORG.departmentName}`,
            styles: {
                default: {
                    document: {
                        run: { font: 'Arial', size: 20, color: '1E293B' },
                        paragraph: { spacing: { line: 276, before: 0, after: 80 } },
                    },
                },
            },
            sections: [
                {
                    properties: {
                        page: {
                            size: { width: 11906, height: 16838 }, // A4
                            margin: { top: 1360, bottom: 1134, left: 1134, right: 1134, header: 520, footer: 520 },
                            borders: {
                                pageBorderTop: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1', space: 14 },
                                pageBorderBottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1', space: 14 },
                                pageBorderLeft: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1', space: 14 },
                                pageBorderRight: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1', space: 14 },
                            },
                        },
                    },
                    headers: {
                        default: new Header({ children: [headerTable] }),
                    },
                    footers: {
                        default: new Footer({ children: [footerTable] }),
                    },
                    children: bodyChildren,
                },
            ],
        });

        return Packer.toBuffer(doc);
    }

    private buildSectionHeadingParagraph(headingText: string): Paragraph {
        return new Paragraph({
            spacing: { before: 180, after: 100 },
            indent: { left: 100 },
            border: {
                left: GREEN_ACCENT_BORDER,
                bottom: THIN_NEUTRAL_BORDER,
            },
            children: [
                new TextRun({
                    text: headingText,
                    bold: true,
                    size: 24,
                    color: '0A7A4B',
                    font: 'Arial',
                }),
            ],
        });
    }
}
