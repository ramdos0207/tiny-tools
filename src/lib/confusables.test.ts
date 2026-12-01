import { describe, expect, it } from 'vitest';
import { flaggedCodePoints } from './chars';
import { findConfusables } from './confusables';

const found = (text: string) => findConfusables(text).map((r) => `${r.text}:${r.key.split(':')[0]}:${r.n}`);

describe('紛らわしい文字', () => {
  it('ラテン文字の単語に混ざったキリル文字', () => {
    const rows = findConfusables('pаypаl を開く');
    expect(rows.map((r) => `${r.text}:${r.key.split(':')[0]}:${r.n}`)).toEqual(['а:script-Latin:2']);
    expect(rows[0].positions).toEqual([1, 4]);
  });

  it('漢字・かなとの組み合わせは混在とみなさない', () => {
    expect(found('α版の Tシャツ と γ-GTP、Δは差')).toEqual([]);
  });

  it('全角と半角の英数字の混在', () => {
    expect(found('iPhoneＸ と 第１0回')).toEqual(['Ｘ:width-full:1', '１:width-full:1']);
  });

  it('カタカナの間の漢字、漢字の間のカタカナ', () => {
    expect(found('コンピュ一タ、カ口リー、第ー回、日本エ業')).toEqual([
      '一:kanji-in-kata:1',
      '口:kanji-in-kata:1',
      'ー:kata-in-kanji:1',
      'エ:kata-in-kanji:1',
    ]);
  });

  it('正当な使い方は拾わない', () => {
    expect(found('パート二、ケース一つ、口コミ、東京タワー、ホームへ戻る、ジャズ――それは、アイス一個')).toEqual([]);
  });

  it('ひらがなとカタカナの取り違え・ダッシュ', () => {
    expect(found('あリがとう、デべロッパー、コンピュ－タ')).toEqual([
      'リ:kata-in-hira:1',
      'べ:hira-in-kata:1',
      '－:dash-in-kata:1',
    ]);
  });

  it('数字の間の英字', () => {
    expect(found('2O24 年、1l0 円、ver 2.0')).toEqual(['O:in-digits:1', 'l:in-digits:1']);
  });

  it('波ダッシュと全角チルダの混在は少ないほうを知らせる', () => {
    expect(found('1〜2、3〜4、5～6')).toEqual(['～:wave:1']);
    expect(found('1〜2、3〜4')).toEqual([]);
  });
});

describe('対になっていないサロゲート', () => {
  it('見えない文字として知らせる', () => {
    expect(flaggedCodePoints('\uD83D')).toEqual([0xd83d]);
    expect(flaggedCodePoints('\uDE00')).toEqual([0xde00]);
    expect(flaggedCodePoints('😀')).toEqual([]);
  });
});
