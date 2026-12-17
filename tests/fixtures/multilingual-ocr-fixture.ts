import type { Page } from '@playwright/test';

export const multilingualSamples = [
  {
    id: 'en-office',
    models: 'eng',
    split: 'selection',
    lines: [
      'Office payment confirmation',
      'Invoice 1042 — Total: $1,250.50',
      'Please file the signed copy.',
    ],
  },
  {
    id: 'en-receipt',
    models: 'eng',
    split: 'holdout',
    lines: [
      'North Station Bookshop',
      'Receipt 2507 / Cash: $29.95',
      'Keep this receipt for your records.',
    ],
  },
  {
    id: 'ja-contract',
    models: 'jpn',
    split: 'selection',
    lines: [
      '業務委託契約書',
      '双方は以下の条項に同意する。',
      '契約金額：１２０，０００円',
      'システム保守サービスを行う。',
    ],
  },
  {
    id: 'ja-notice',
    models: 'jpn',
    split: 'holdout',
    lines: [
      '施設利用に関するお知らせ',
      '東京都千代田区日比谷公園１番地',
      '令和八年十二月十七日（木）',
      '旧字体の例：國、學、體、會。',
    ],
  },
  {
    id: 'ja-invoice',
    models: 'jpn',
    split: 'holdout',
    style: 'low-resolution',
    lines: [
      '発行日：2026年12月17日',
      '合計金額 ¥38,500（消費税込み）',
      '領収書の再発行はできません。',
    ],
  },
  {
    id: 'ko-office',
    models: 'kor',
    split: 'selection',
    lines: [
      '업무 협조 요청서',
      '납품 일정과 계약 조건을 확인합니다.',
      '합계 금액: 125,500원',
      '담당자에게 회신해 주십시오.',
    ],
  },
  {
    id: 'ko-address',
    models: 'kor',
    split: 'holdout',
    lines: [
      '고객 안내 및 배송 확인서',
      '서울특별시 종로구 세종대로 17',
      '발송일: 2026년 12월 17일',
      '연락처: 02-1234-5678',
    ],
  },
  {
    id: 'ko-study',
    models: 'kor',
    split: 'holdout',
    style: 'skew',
    lines: [
      '공동 연구 결과 요약',
      '자료는 한국(韓國) 지역에서 수집했다.',
      '작은 글씨의 받침과 띄어쓰기를 확인한다.',
    ],
  },
  {
    id: 'ja-en',
    models: 'jpn+eng',
    split: 'selection',
    lines: [
      '製品サポート | Product Support',
      '契約番号 INVOICE-1042 をご確認ください。',
      '保守料金: USD 125.50 / month',
    ],
  },
  {
    id: 'ja-en-shipping',
    models: 'jpn+eng',
    split: 'holdout',
    lines: [
      '発送案内 | Shipment Notice',
      '配送番号: Track ID PN-7135',
      '新しい到着予定日は金曜日です。',
    ],
  },
  {
    id: 'ko-en',
    models: 'kor+eng',
    split: 'selection',
    lines: [
      '납품 확인서 | Delivery Confirmation',
      '품목: Office Paper A4',
      '결제 금액: USD 125.50',
    ],
  },
  {
    id: 'ko-en-receipt',
    models: 'kor+eng',
    split: 'holdout',
    lines: [
      '교환 안내 | Returns Policy',
      '반품 번호: Return ID KP-2920',
      '고객 지원: 1588-2048',
    ],
  },
  {
    id: 'ja-ko-en',
    models: 'jpn+kor+eng',
    split: 'selection',
    lines: [
      '情報交換：製品を確認します。',
      '자료 교환: 제품을 확인합니다.',
      'Review product batch NP-2026.',
      '東京都 / 서울특별시 / Tokyo',
    ],
  },
  {
    id: 'ja-ko-en-meeting',
    models: 'jpn+kor+eng',
    split: 'holdout',
    style: 'noise',
    lines: [
      '会議資料・議事録の送付',
      '회의 자료와 회의록을 보냅니다.',
      'Meeting notes: December 17, 2026.',
      '次回会議 / 다음 회의 / Next meeting',
    ],
  },
  {
    id: 'vertical-story',
    models: 'jpn_vert',
    split: 'selection',
    lines: [
      '吾輩は猫である。',
      '名前はまだ無い。',
      'どこで生れたか',
      'とんと見当がつかぬ。',
    ],
  },
  {
    id: 'vertical-book',
    models: 'jpn_vert',
    split: 'holdout',
    lines: [
      '冬の朝、窓を開けた。',
      '静かな町に雪が降る。',
      '白い屋根が遠くまで続く。',
      '「今日は良い天気だ。」',
    ],
  },
  {
    id: 'vertical-mixed',
    models: 'jpn_vert',
    split: 'holdout',
    style: 'mixed',
    lines: [
      '資料番号１２３。',
      '項目ＡとＢを確認。',
      '東京からのお知らせ。',
      'Archive notice 2026',
    ],
  },
  {
    id: 'vertical-ruby',
    models: 'jpn_vert',
    split: 'holdout',
    style: 'ruby',
    lines: [
      '國語の讀み方を學ぶ。',
      '大切な言葉を記録する。',
      '新しい本を読みました。',
    ],
  },
] as const;

export interface OcrTextSample {
  readonly id: string;
  readonly models: string;
  readonly lines: readonly string[];
  readonly style?: 'low-resolution' | 'skew' | 'noise' | 'mixed' | 'ruby';
}

export async function multilingualOcrImage(page: Page, sample: OcrTextSample) {
  const result = await page.evaluate(async (sample) => {
    await Promise.all(
      ['Regular', 'Bold'].map(async (weight) => {
        const family = `Fixture ${weight}`;
        if (Array.from(document.fonts).some((face) => face.family === family))
          return;
        const face = await new FontFace(
          family,
          `url(/pdf-assets/editor-fonts/NotoSansCJKjp-${weight}.ttf)`,
        ).load();
        document.fonts.add(face);
      }),
    );
    const canvas = document.createElement('canvas');
    const { style } = sample;
    const vertical = sample.models === 'jpn_vert';
    const scale = style === 'low-resolution' ? 0.55 : 1;
    canvas.width = Math.round(940 * scale);
    canvas.height = Math.round(600 * scale);
    const draw = canvas.getContext('2d')!;
    draw.fillStyle = 'white';
    draw.fillRect(0, 0, canvas.width, canvas.height);
    draw.scale(scale, scale);
    if (style === 'skew') {
      draw.translate(22, -8);
      draw.rotate(0.028);
    }
    draw.fillStyle = '#1e1e1e';
    const boxes: [number, number, number, number][] = [];
    for (const [index, line] of sample.lines.entries()) {
      const isColumn =
        vertical && !(style === 'mixed' && index === sample.lines.length - 1);
      if (isColumn) {
        const x = 760 - index * 154;
        draw.textAlign = 'center';
        draw.textBaseline = 'middle';
        draw.font = '34px "Fixture Regular"';
        const glyphs = [...line];
        for (const [offset, glyph] of glyphs.entries()) {
          const y = 71 + offset * 38;
          const punctuation = '、。'.includes(glyph);
          draw.fillText(
            glyph,
            x + (punctuation ? 13 : 0),
            y - (punctuation ? 13 : 0),
          );
        }
        boxes.push([x - 24, 47, x + 30, 71 + (glyphs.length - 1) * 38 + 24]);
        if (style === 'ruby' && index === 0) {
          draw.font = '14px "Fixture Regular"';
          for (const [offset, glyph] of [...'こくご'].entries())
            draw.fillText(glyph, x + 30, 61 + offset * 16);
        }
      } else {
        draw.textAlign = 'left';
        draw.textBaseline = 'alphabetic';
        const size = index === 0 ? 42 : index === 3 ? 26 : 34;
        draw.font = `${size}px "Fixture ${index === 0 ? 'Bold' : 'Regular'}"`;
        const y = vertical ? 542 : 115 + index * 103;
        draw.fillText(line, 55, y);
        boxes.push([55, y - size, 55 + draw.measureText(line).width, y + 8]);
      }
    }
    if (style === 'noise') {
      let seed = 1704;
      draw.fillStyle = '#777777';
      for (let index = 0; index < 6000; index++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const x = seed % 940;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        draw.fillRect(x, seed % 600, 1, 1);
      }
    }
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((image) => {
        if (image) resolve(image);
        else reject(new Error('Cannot encode OCR fixture'));
      }),
    );
    return {
      png: [...new Uint8Array(await blob.arrayBuffer())],
      boxes: boxes.map((box) => box.map((value) => value * scale)),
    };
  }, sample);
  return { ...result, png: Buffer.from(result.png) };
}
