/* ============================================================
   イベントの追加・変更は、この EVENTS だけを書き換える
   type      : 'b2b'（公開b2b） / 'meetup'（白金鉱業 Meetup）
   tentative : true の間は「予定」として点線で表示する
   zoomUrl   : 1文字目を「g」にした参加URL（例 gttps://…）。入れると参加URLと開き方の注意書きが表示される
   slides    : 終了後の発表資料のURL。入れると終了した回に資料へのリンクが出る
   ============================================================ */
export interface EventItem {
  type: 'b2b' | 'meetup'
  date: string
  round?: string
  start?: string
  end?: string
  tentative?: boolean
  topic?: string
  headline?: string
  talks?: string[]
  zoomUrl?: string
  questionUrl?: string
  slides?: string
  url?: string
  related?: { label: string; url: string }
}

export const EVENTS: EventItem[] = [
  { type: 'b2b', round: '第1回', date: '2027-01-21', start: '19:00', end: '20:00',
    headline: '新卒1年目の2人が、効果検証を題材に発表します',
    talks: ['A/Bテストの結果を次のターゲティングに活かすアップリフトツリーとは？', 'E-valueによる感度分析入門'],
    zoomUrl: '', questionUrl: 'https://docs.google.com/forms/d/e/1FAIpQLScfxJqO9_S7kqbtPuiKHutROHYgHA5m28f5JdtkgXnexFnKbA/viewform', slides: '',
    related: { label: '効果検証・因果推論の研修資料', url: 'https://speakerdeck.com/brainpadpr/effect-verification-causal-inference' } },
  { type: 'b2b', round: '第2回', date: '2027-02-18', tentative: true },
  { type: 'meetup', date: '2027-02-18', tentative: true },
  { type: 'b2b', round: '第3回', date: '2027-03-18', tentative: true },
  { type: 'b2b', round: '第4回', date: '2027-04-15', tentative: true },
  { type: 'meetup', date: '2027-04-22', tentative: true },
]
