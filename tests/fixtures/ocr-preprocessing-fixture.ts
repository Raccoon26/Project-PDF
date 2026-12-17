import type { Page } from '@playwright/test';
import {
  multilingualOcrImage,
  type OcrTextSample,
} from './multilingual-ocr-fixture.ts';

type Damage =
  | 'inverted'
  | 'faint'
  | 'shadow'
  | 'skew'
  | 'quarter'
  | 'tiny'
  | 'specks'
  | 'blur';
interface DamagedSample extends OcrTextSample {
  readonly damage: Damage;
  readonly split: 'development' | 'independent';
}

export const damagedSamples: readonly DamagedSample[] = [
  {
    id: 'ja-inverted-tuning',
    split: 'development',
    models: 'jpn',
    damage: 'inverted',
    lines: [
      '受付番号：12345',
      '請求書の控えを提出してください。',
      '合計金額は三万円です。',
    ],
  },
  {
    id: 'en-skew-tuning',
    split: 'development',
    models: 'eng',
    damage: 'skew',
    lines: [
      'Private records stay on your device.',
      'Invoice 4328  Amount: $32.16',
      'Please verify the original due date.',
    ],
  },
  {
    id: 'ja-inverted',
    split: 'independent',
    models: 'jpn',
    damage: 'inverted',
    lines: [
      '住民票の交付申請書',
      '受付窓口：東京都港区',
      '令和七年六月十一日',
      '交付手数料：３００円',
    ],
  },
  {
    id: 'ja-shadow',
    split: 'independent',
    models: 'jpn',
    damage: 'shadow',
    lines: [
      '契約変更の確認書',
      '契約の期間は翌年三月までとする。',
      '請求番号：第３０８号',
      '合計金額は１２，８００円です。',
    ],
  },
  {
    id: 'ja-tiny',
    split: 'independent',
    models: 'jpn',
    damage: 'tiny',
    lines: [
      '備品の購入明細',
      '納入先は大阪市北区の事務所。',
      '請求額 ¥43,210（消費税込）',
      '控えは翌月末まで保管してください。',
    ],
  },
  {
    id: 'ja-vertical-skew',
    split: 'independent',
    models: 'jpn_vert',
    damage: 'skew',
    lines: [
      '山の上に月が見える。',
      '川の水は静かに流れる。',
      '春風が菜の花を揺らす。',
      '旅の記録をここに残す。',
    ],
  },
  {
    id: 'ja-vertical-inverted',
    split: 'independent',
    models: 'jpn_vert',
    damage: 'inverted',
    lines: [
      '海辺の町に着いた。',
      '小さな船が港へ帰る。',
      '夕日の色が水に映る。',
    ],
  },
  {
    id: 'en-faint',
    split: 'independent',
    models: 'eng',
    damage: 'faint',
    lines: [
      'City library membership renewal',
      'Account 76521    Amount: $27.65',
      'Applications close on October 3.',
    ],
  },
  {
    id: 'en-quarter',
    split: 'independent',
    models: 'eng',
    damage: 'quarter',
    lines: [
      'Office inventory summary',
      'Case 2174  Total: $186.95',
      'Store the signed record safely.',
    ],
  },
  {
    id: 'ko-specks',
    split: 'independent',
    models: 'kor',
    damage: 'specks',
    lines: [
      '공공 도서관 이용 안내',
      '대출 기간은 십사 일입니다.',
      '문의 전화: 02-3456-7890',
      '서울특별시 중구 세종대로',
    ],
  },
  {
    id: 'ko-en-shadow',
    split: 'independent',
    models: 'kor+eng',
    damage: 'shadow',
    lines: [
      '교육 일정 | Training Schedule',
      '참가 번호: Group B-204',
      '참가 비용: 45,000원',
    ],
  },
  {
    id: 'ja-en-blur',
    split: 'independent',
    models: 'jpn+eng',
    damage: 'blur',
    lines: [
      '出荷確認 | Dispatch Report',
      '送り状番号: TRACK-8394',
      '到着予定日は十二月十日です。',
    ],
  },
];

export async function damagedOcrImage(page: Page, sample: DamagedSample) {
  const { png } = await multilingualOcrImage(page, sample);
  const degraded = await page.evaluate(
    async ({ damage, bytes }) => {
      const image = await createImageBitmap(
        new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
      );
      const canvas = document.createElement('canvas');
      canvas.width =
        damage === 'quarter'
          ? image.height
          : damage === 'tiny'
            ? Math.round(image.width * 0.43)
            : image.width;
      canvas.height =
        damage === 'quarter'
          ? image.width
          : damage === 'tiny'
            ? Math.round(image.height * 0.43)
            : image.height;
      const draw = canvas.getContext('2d')!;
      draw.fillStyle = '#fff';
      draw.fillRect(0, 0, canvas.width, canvas.height);
      draw.save();
      if (damage === 'quarter' || damage === 'skew') {
        draw.translate(canvas.width / 2, canvas.height / 2);
        draw.rotate(damage === 'quarter' ? Math.PI / 2 : 0.06981317);
        draw.translate(-image.width / 2, -image.height / 2);
      }
      if (damage === 'inverted') draw.filter = 'invert(1)';
      if (damage === 'blur') draw.filter = 'blur(1.8px)';
      const rotated = damage === 'quarter' || damage === 'skew';
      draw.drawImage(
        image,
        0,
        0,
        rotated ? image.width : canvas.width,
        rotated ? image.height : canvas.height,
      );
      draw.restore();
      image.close();
      if (damage === 'faint') {
        draw.fillStyle = 'rgb(204 204 204 / 70%)';
        draw.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (damage === 'shadow') {
        const shade = draw.createLinearGradient(
          0,
          0,
          canvas.width,
          canvas.height * 0.5,
        );
        shade.addColorStop(0, 'rgb(36 36 36 / 60%)');
        shade.addColorStop(0.48, 'rgb(250 250 250 / 35%)');
        shade.addColorStop(1, 'rgb(48 48 48 / 50%)');
        draw.fillStyle = shade;
        draw.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (damage === 'specks') {
        let seed = 4771;
        draw.fillStyle = '#575757';
        for (let index = 0; index < 11000; index++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const x = seed % canvas.width;
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          draw.fillRect(x, seed % canvas.height, 1, 1);
        }
      }
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((value) =>
          value
            ? resolve(value)
            : reject(new Error('Could not create test image')),
        ),
      );
      return [...new Uint8Array(await blob.arrayBuffer())];
    },
    { damage: sample.damage, bytes: [...png] },
  );
  return Buffer.from(degraded);
}
