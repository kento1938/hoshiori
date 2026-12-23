// 『宵ノ浮島篇』の台本。行は「だれ:表情|せりふ」。ask は選択肢、fx は途中の出来事
export const CAST = {
  nagi: { name: 'ナギ', role: '星折り師', c: '#4f7fe0' }, chiyo: { name: 'チヨ', role: '灯もりの折り鶴', c: '#d8433a' }, koharu: { name: 'コハル', role: '茶屋の看板娘', c: '#d9663a' }, shizuku: { name: 'シズク', role: '鏡ヶ池の巫女', c: '#3f8fd0' },
  tokiwa: { name: 'トキワ', role: 'からくり工匠', c: '#a8652a' }, subaru: { name: 'スバル', role: '居眠り天文係', c: '#6a5fc8' }, yosuga: { name: 'ヨスガ', role: '墨染の塔のあるじ', c: '#7a3a5a' }, n: { name: '', role: '', c: '#1c2757' },
};
// 相棒の呼び名。ほんとうの名前は、物語の最後にもどる
export const BUDDY = { form: 'crane', named: false, set(form, named) { BUDDY.form = form; BUDDY.named = named; CAST.chiyo.name = named ? 'ヒオリ' : 'チヨ'; CAST.chiyo.role = form === 'human' ? '灯もり' : '灯もりの折り鶴'; } };
const love = (id, n = 1) => ({ bond: [id, n] });

export const TALK = {
  wake: ['n:|……紙の折れる音がする。', 'chiyo:worry|……起きて。ねえ、起きてってば。', 'chiyo:happy|よかった！ まる一日、ここで眠ってたんだよ。筆をにぎったまま。', 'nagi:calm|……折り鶴が、しゃべってる。', 'chiyo:angry|しゃべるよ！ 灯もりだもん。ほら、灯だって持ってる。', 'nagi:calm|……ここは？', 'chiyo:talk|宵ノ浮島。雲の上の、星にいちばん近い島。……だったところ。', { look: [0, 26, 152] }, 'chiyo:sad|見て。三日まえの夜に、島の色も、空の星も、ぜんぶ墨でぬりつぶされちゃった。',
    { ask: [['だれが、そんなことを？', ['chiyo:worry|わからない。あの塔のてっぺんに、灯がひとつ見えるだけ。……ちょっと、さびしそうな灯。']], ['きみは、だいじょうぶ？', ['chiyo:wow|え、わたし？ ……ふふ。最初にそれ聞くんだ。へんなひと。'], love('chiyo')]] },
    'chiyo:talk|チヨって呼んで。この星見台の、灯もり。ほんとの名前は、星が落ちた夜に、墨でにじんじゃったの。……きみは星折り師でしょ？ その筆を見ればわかるよ。', 'nagi:calm|ナギだ。師匠に言われて来た。「島の願いを、折り直してこい」。それだけ言って、追いだされた。', 'chiyo:brave|じゃあ決まり！ 失くした紋をとりもどして、島に色をかえそう。わたしも、いっしょに行く。'],
  mitate: ['chiyo:wow|待って。あの光の切れはし……ばらばらだけど、どこかから見たら、ひとつの形にならない？', 'chiyo:talk|「見立て」っていうの。光る足あとのあたりに立って、いちばんきれいに重なる向きをさがしてみて。'],
  tri: ['nagi:calm|……焔。指が、おぼえてる。', 'chiyo:happy|それ！ それが紋！ この先の灯籠に、灯してみて。'],
  lamp: ['chiyo:talk|灯の輪のなかには、墨のものは入れない。あぶなくなったら、灯籠まで走ってね。墨も灯も、もとにもどるから。'],
  foes: ['chiyo:worry|……来る！ 忘れられた願いが、墨を吸って、あばれてるの。', 'chiyo:brave|頭の上の紋と、おなじ紋を描いて！ 押さえたままなら、もっと溜まる。輪が閉じた瞬間が、いちばん強いよ！'],
  after: ['nagi:calm|……いま、文字が見えた。「おかあさんの せきが とまりますように」。', 'chiyo:sad|うん。妖はね、だれにも読んでもらえなかった願いなの。ほどいて、読んであげると、星になって空へ還る。', 'chiyo:happy|だから、たおすんじゃなくて、還すの。……さ、里はすぐそこ！'],
  village: ['koharu:sad|いらっしゃいませ……。灰色だんご、灰色まんじゅう、灰色茶。どれも、おなじ味がします。', 'chiyo:worry|コハル、たいへん！ 目が死んでる！', 'koharu:sad|だんごは色が命なんです。いまは「おなやみだんご」って名前で売ってます。売れません。', 'nagi:calm|……一本くれ。', 'koharu:wow|えっ。',
    { ask: [['うまい', ['koharu:happy|うそでもうれしい！ ……あれ？ だんごに、ちょっと色がもどってる！？'], love('koharu')], ['灰の味がする', ['koharu:happy|正直！ 気に入りました！ ……あれ？ 怒ったら、だんごに色が！？'], love('koharu')]] }, { restore: 'village' }, 'chiyo:wow|里の色が……！', 'koharu:happy|お客さん、星折り師さまなんですね！ これ持っていって！ 灯がへったら食べてください。', { dango: 3 },
    'koharu:talk|色をなくした場所は、まだあります。西の「鏡ヶ池」、東の「千年杉の工房」、その奥の「風車の丘」。みんな、困ってるはずです。', 'chiyo:brave|三つとも、紋の気配がする。どこからでも行けるよ。きみが決めて。'],
  // 鏡ヶ池
  ice: ['shizuku:calm|水は、うつすだけ。きれいとも、きたないとも申しません。', 'shizuku:calm|……ですから、あなたの寝ぐせのことも、申しません。', 'nagi:worry|言ってる。', 'shizuku:worry|三日まえから、池がなにもうつさなくなりました。中の島の祠に、氷の紋があるはずなのですが、舟も墨に沈んでしまって。',
    { ask: [['泳いでいく', ['shizuku:wow|墨の池を？ ……ふふ。よい度胸ですが、上がるころには、あなたも掛け軸です。'], love('shizuku')], ['水が凍ればいいのか', ['shizuku:smile|話がはやくて助かります。岸辺に、紋のかけらが散っております。'], love('shizuku')]] }],
  ice2: ['shizuku:wow|……氷。では、池へ向けて描いてください。足もとは、わたしがささえます。'],
  ice3: ['shizuku:happy|うつりました。空と、あなたと、……チヨさん？', 'chiyo:smile|なあに？', 'shizuku:worry|…………いえ。水の、見まちがいでしょう。', 'n:|水面のチヨは、まっ白な紙だった。そのとなりで、小さな子どもの手が、ていねいに折り目をつけていた。', 'shizuku:brave|わたしも力をお貸しします。凍えるほど困ったときは、お呼びください。'],
  // 工房
  bolt: ['tokiwa:angry|帰れ。いま、機嫌と歯車のかみ合わせが悪い。', 'chiyo:happy|トキワさん、いつもどおりだね！', 'tokiwa:angry|千年杉の大時計が止まった。島の時間はな、あれが回して、流れてる。止まったままなら、朝は来ねえ。',
    { ask: [['直せるのか', ['tokiwa:brave|だれに聞いてる。……いるのは雷だ。それも、三つの避雷針へ、一気にだ。'], love('tokiwa')], ['手伝わせてくれ', ['tokiwa:talk|……ふん。弟子でもねえのに、いい目をしやがる。いるのは雷だ。'], love('tokiwa', 2)]] }, 'tokiwa:talk|杉の根もとに、雷の落ちたあとがある。見えるやつには、紋に見えるらしい。'],
  bolt2: ['tokiwa:brave|それだ！ 避雷針は三本。ひとつ目に落としたら、三十秒で全部だ。走れ！'],
  bolt3: ['tokiwa:happy|回った……！ 聞こえるか。島の、心臓の音だ。', 'tokiwa:talk|礼だ。危なくなったら呼べ。でかい雷を落としてやる。', 'tokiwa:worry|……なあ、鶴の。あんた、千年まえの図面にも載ってるんだが。', 'chiyo:worry|え？ ……やだなあ。鶴なんて、みんな似た顔だよ。'],
  // 風車の丘
  wind: ['subaru:calm|……ぐう。', 'nagi:calm|おい。', 'subaru:calm|星がないとね、起きてる理由がなくて。ぼくはスバル。天文係。いまは、枕係。',
    { ask: [['となりで寝る', ['subaru:happy|……きみ、見どころがあるね。はい、枕の半分。', 'chiyo:angry|ふたりとも起きて！'], love('subaru', 2)], ['星をとりもどす', ['subaru:wow|……へえ。寝言じゃなさそうだ。'], love('subaru')]] }, 'subaru:talk|望遠鏡の玉が、嵐で浮島へ飛ばされちゃってね。風の紋があれば、昇っていけるんだけど。', 'subaru:talk|風は、目に見えない。でも、散ったものの向きを見れば、わかるよ。ほら、そこ。'],
  wind2: ['subaru:happy|うずまきだ。描くと風が立つ。乗って、紙の翼で浮島までどうぞ。……ぼくは寝て待つ。'],
  wind3: ['subaru:wow|ほんとうに取ってきた。……ありがとう。ひさしぶりに、起きててよかった。', 'subaru:talk|ひとつ教えるよ。星っていうのはね、「かなった願い」じゃない。「読んでもらえた願い」なんだ。', 'subaru:worry|それを塗りつぶしたやつは、たぶん……読まれたら困る願いを、ひとつ持ってる。'],
  // ヨスガ
  night: ['koharu:worry|星折り師さま！ 空が……！', { sky: .5, ink: 1 }, { show: ['yosuga', 0, 60] }, 'yosuga:calm|三つも返したか。よく働く。', 'nagi:angry|……おまえが、塔のあるじか。', 'yosuga:calm|ヨスガ。むかし、おまえとおなじ仕事をしていた者だ。', 'yosuga:sad|手を引け、星折り師。星が満ちれば、いちばん大事なものがほどける。', 'chiyo:worry|……どうして、わたしを見るの。', { ask: [['どういう意味だ', ['yosuga:calm|意味を知ってからでは、おまえの筆は動かなくなる。']], ['チヨに近づくな', ['yosuga:sad|…………。その言葉、千年まえに、わたしも言った。'], love('chiyo', 2)]] },
    'yosuga:angry|「墨喰い」を放つ。灯のない場所を歩くな。……忠告だ。', { hide: 'yosuga' }, 'chiyo:worry|あの影、わたしたちを追ってくる！ 灯籠を灯しながら、西の奥の社まで走ろう！ 月の紋なら、影をはらえる！'],
  moon: ['chiyo:happy|はあ、はあ……。着いた、月隠れの社。', 'chiyo:worry|ナギ。紋のかけらが見える。はやく、影が来るまえに！'],
  moon2: ['nagi:brave|月よ、灯を抱け。', { ink: 0 }, 'n:|まるい光がひろがり、墨喰いは、一枚の黒い紙になって、ひらりと落ちた。', 'chiyo:happy|やった……！ ……あれ。', 'n:|月あかりが、チヨの羽を透かす。紙のうらに、うすく、だれかの字が浮かんでいた。', 'chiyo:worry|……ねえ、ナギ。わたしの中に、なにか書いてあるみたい。じぶんじゃ、読めないの。だれが折ってくれたのかも、思いだせない。',
    { ask: [['読めなくても、チヨはチヨだ', ['chiyo:smile|……ずるい。そういうの、さらっと言うんだから。'], love('chiyo', 2)], ['いっしょに読もう', ['chiyo:brave|……うん。こわいけど、きみとなら。'], love('chiyo', 2)]] }, 'chiyo:worry|待って。星見台のほうが光ってる。……妖の群れだ。灯が消えたら、わたしたちの帰る場所がなくなる！'],
  defend: ['chiyo:brave|ここはわたしの持ち場。願い灯を守って！ 描いて、重ねて、撃つ。いつもの、あれ！'],
  defend2: ['chiyo:happy|守りきった……！ ありがとう、ナギ。', 'subaru:wow|おーい。起きてるうちに言いに来たよ。北の窪地に、星がひとつ落ちた。墨の下から、だれかが呼んでる。'],
  star: ['subaru:worry|落ちてきたのは、いちばん最初の星。千年まえの、はじめての願いだ。……読んでごらん。', 'n:|星のなかに、千年まえの夜がうつる。ひとりぼっちの子が、千羽めの鶴を折っている。紙のうらに、つたない字を書いて。', 'n:|「ともだちが、ひとり、ほしい」　――よすが。', 'n:|その夜、千羽めの鶴は、人の姿になって笑った。', 'chiyo:calm|…………そっか。', 'chiyo:smile|わたしの中の字、これだ。千羽折って、さいごの一羽に、灯をひとつくれたの。それが、わたし。……名前のところだけ、まだ、にじんでて読めないけど。', 'nagi:worry|チヨ。', 'subaru:talk|空を墨で塗った夜に、灯が弱って、この子は紙にもどってしまったんだね。……守りたかったはずなのに。', 'subaru:sad|願いは、読まれたら星になる。空がもとどおりになれば、この子も、空へ還る。……だから、あのひとは空を塗ったんだ。',
    { ask: [['星は、返さない', ['chiyo:sad|だめ。それじゃ、お母さんの咳も、だれかの「ごめんね」も、ずっと読まれないまま。', 'chiyo:brave|わたし、灯もりだもん。みんなの灯を、消したくない。'], love('chiyo', 2)], ['チヨが決めていい', ['chiyo:wow|……はじめて言われた、それ。', 'chiyo:brave|じゃあ決める。行く。行って、あのひとと、ちゃんと話す。'], love('chiyo', 3)]] }, 'chiyo:talk|星の紋、ここに残ってる。いっしょに見つけて。'],
  star2: ['subaru:brave|六つそろった。塔の封は、焔・氷・雷・風・月・星、ぜんぶで開く。', 'koharu:happy|みんなで来ちゃいました！ だんご、焼きたてです！', { dango: 3 }, 'koharu:talk|そうだ、お守りがわりに。里の古い祭りには、七つめの紋があったんですって。「花びらふたつ、下でとじる。ひと筆で、想うひとを」。……形、わかります？'],
  tower: ['yosuga:calm|来たか。その顔は、もう知っている顔だ。', 'chiyo:talk|ヨスガ。……ともだち、ほしかったんだね。', 'yosuga:sad|千年だ。折っても、折っても、還っていく。最後に残ったおまえまで、空へやれと？', 'nagi:brave|決めるのは、おまえでも、おれでもない。', 'yosuga:angry|ならば筆で語れ、星折り師。わたしの墨を、読んでみろ！'],
  phase2: ['yosuga:angry|まだだ。まだ、夜は終わらせない！'], phase3: ['chiyo:worry|泣いてる……。あの墨、ぜんぶ、涙だったんだ。', 'yosuga:sad|見るな……！'],
  last: ['yosuga:sad|……負けだ。好きに、読め。', 'chiyo:smile|ね、ヨスガ。わたし、楽しかったよ。千年、ずっと。', 'chiyo:talk|ナギ。最後の紋は、きみが描いて。どれでも、わたしはうらまない。', 'n:|うずまきは、ほどいて空へ還す紋。丸は、夜ごと抱いて守る紋。……もうひとつ、だれかの想いを結ぶ紋が、あった気がする。'],
  endSpiral: ['n:|うずまきが、チヨを、やさしくほどいていく。', 'chiyo:happy|わあ……。わたし、こんなに大きな紙だったんだ。', 'chiyo:smile|ナギ。見つけてね。いちばん、うるさく光るから。', { star: 1 }, 'yosuga:sad|…………ああ。読めた。「ともだちが、ひとり、ほしい」。……名前も、そこに。灯を織る子で、ヒオリ。わたしが、つけたんだ。', 'nagi:brave|――ヒオリ！', 'n:|真上の、ひときわ明るい星が、またたいて。まっすぐ、落ちてきた。', { human: 'fall' }, 'chiyo:happy|呼んだ！？', 'nagi:wow|…………早い。', 'chiyo:smile|だって、いちばん大きな声だったもん。……ただいま、ナギ。ただいま、ヨスガ。', 'yosuga:smile|…………おかえり、ヒオリ。'],
  endCircle: ['n:|まるい月が、島をつつむ。星は半分だけもどり、夜はすこし長くなった。', 'n:|月あかりが、羽のうらの、にじんだ名前を透かしていく。', 'yosuga:wow|……読める。千年、にじんだままだったのに。', 'yosuga:sad|ヒオリ。灯を織る子で、ヒオリ。……おまえの名だ。わたしが、つけた。', 'chiyo:wow|ヒオリ……。あ。……あ！ 思いだした！', { human: 1 }, 'chiyo:happy|見て、手！ 指、ちゃんと五本ある！', 'nagi:calm|……折り鶴じゃ、なくなった。', 'chiyo:smile|もとから、こっちだよ。……ふふ。ただいま。', 'yosuga:calm|……残りの願いは、わたしが読む。一晩に一枚ずつ。千年かかっても。', 'nagi:calm|手伝う。', 'chiyo:happy|じゃあ、わたしは灯をつける係！ 今度は羽じゃなくて、この手で。'],
  endHeart: ['n:|花びらふたつ、下でとじる。ひと筆の、想いの紋。', 'yosuga:wow|それは……祭りの……！', 'n:|里のほうから、あかりが昇ってくる。ひとつ、ふたつ、数えきれないほど。', 'koharu:happy|「チヨちゃんと、また、お店をあけたい！」', 'shizuku:smile|「あの方の、にぎやかな声を、水にうつしていたい」', 'tokiwa:brave|「鶴の分の止まり木は、もう作っちまった」', 'subaru:happy|「となりで、起きててほしい」', 'n:|古い願いは空へ還り、新しい願いが、チヨを折り直す。', 'chiyo:wow|羽のうら、みんなの字でいっぱいだ。ふふ、くすぐったい。……あ。まんなかに、名前がある。', 'yosuga:sad|わたしの字だ。灯を織る子で、「ヒオリ」。', { human: 1 }, 'koharu:wow|チヨちゃんが、人に！？', 'chiyo:happy|ヒオリだよ！ ……チヨでも、いいけど！', 'tokiwa:talk|……止まり木、椅子に直しとくか。', 'yosuga:smile|…………ともだちは、ひとりじゃ、なかったのか。', 'chiyo:happy|ほら、ヨスガも来て！ だんご、冷めちゃうよ！'],
  happy: ['n:|こうして島に、色と、星と、にぎやかな声がもどりました。', 'n:|めでたし、めでたし。'],
  free: ['chiyo:happy|空、すごいね……！ まだ読まれてない短冊も、島のどこかにあるみたい。', 'chiyo:smile|歩くの、ひさしぶり。転んだら、起こしてね。……さ、ゆっくり、さがそ！'],
};

// 旅のあいだの、ひとこと会話（何度でも話せる）
export const CHAT = {
  chiyo: ['chiyo:happy|見て、この草！ 踏んでもすぐ起きあがる。えらい。わたしなんて、しわになったら三日はもどらないのに。', 'chiyo:worry|雨はきらい。ふやけるから。……笑わないで。ほんとに、ふやけるんだから。', 'chiyo:talk|知ってる？ 紋は、うまく描くより、気持ちよく描いたほうが強いんだって。', 'chiyo:smile|きみが紋を描いてる横顔、けっこう好きだよ。……集中しすぎて、口あいてるけど。', 'chiyo:worry|暗くなると、ちょっと苦手。灯もりなのにね。ないしょだよ。'],
  hiori: ['chiyo:happy|雨、平気だった！ ふやけない！ ……でも、風邪はひくんだって。どっちがいいと思う？', 'chiyo:wow|だんごって、こういう味だったんだ。千年、香りだけでがまんしてたんだから。', 'chiyo:talk|知ってる？ 紋は、うまく描くより、気持ちよく描いたほうが強いんだって。', 'chiyo:smile|きみが紋を描いてる横顔、けっこう好きだよ。……集中しすぎて、口あいてるけど。', 'chiyo:calm|ときどき、折り鶴にもどりたい日もあるの。かばんに入れてもらえるし。'],
  koharu: ['koharu:happy|焼きたてどうぞ！ 三本まで持てますよ！', 'koharu:talk|星が落ちた夜、わたし、流れ星だと思ってお願いごとしちゃいました。「いそがしくなりますように」って。かないすぎです。'],
  shizuku: ['shizuku:calm|「雪月花」は、氷と風と月を重ねるのだそうです。……見てみたいものです。', 'shizuku:smile|寝ぐせ、直っておりませんね。……申しませんと、申しましたのに。'],
  tokiwa: ['tokiwa:talk|溜めすぎると暴発する。歯車も、人間も、おなじだ。', 'tokiwa:brave|雷を三つ重ねてみろ。「神鳴り」だ。おれの師匠が、それで屋根を飛ばした。'],
  subaru: ['subaru:calm|見つけた短冊は、ぜんぶ星図に書いておくよ。……起きたら。', 'subaru:talk|浮島のてっぺんは、風の通り道だ。うずまきを描けば、どこからでも昇れる。'], yosuga: ['yosuga:calm|……その紋、いい線だ。', 'yosuga:smile|今夜は、七枚読んだ。よい願いばかりだった。'],
};

// 島に散らばった短冊（読むと星が一つもどる）
export const SLIPS = [
  [-14, 34, '犬のしっぽが、もういっぽんほしい。犬も、そう言ってる。', '五歳'], [24, 70, 'となりの席の子の、名前のよびかたを、まちがえませんように。', '転校生'], [-26, 100, '母の、せきが止まりますように。', '名なし'], [-92, 116, '水切り、十回。いや、九回でいい。', '池の子'], [92, 108, '師匠が、一回だけ、ほめてくれますように。', '見習い'], [44, 130, 'かくれんぼ、まだ終わってないって、だれか、いってあげて。', 'もういいよ'],
  [88, 214, '高いところが平気になりますように。いま、書いてる場所が高い。', '凧の番'], [98, 168, 'わすれものを、とりにもどる勇気。', '旅の人'], [-98, 206, 'あの日の「ごめんね」が、とどきますように。', '月の客'], [-30, 170, '百まで生きたいとは言わん。九十九でよい。', '長老'], [30, 222, '次の夏も、おなじ顔ぶれで。', '祭りの係'], [-26, 262, 'ここまで来た人へ。いい夜を。', '先客'],
];
export const CHESTS = [[-20, 20, 'dango'], [30, 98, 'flame'], [-88, 104, 'dango'], [104, 194, 'flame'], [-44, 214, 'ink'], [14, 262, 'ink'], [56, 160, 'dango']];
export const CAMPS = [ // 里の外をうろつく妖
  [-34, 96, 'crane crane fox'], [44, 96, 'crane balloon crane'], [-84, 134, 'fox fox crane'], [88, 134, 'fox shuriken fox'], [74, 172, 'crane shuriken balloon'], [-86, 172, 'fox crane fox'], [12, 106, 'balloon crane'], [34, 230, 'kabuto shuriken shuriken'], [-36, 232, 'fox kabuto'], [22, 150, 'kabuto fox'], [-26, 148, 'kabuto crane crane'],
];
export const ORDER_G = ['tri', 'sq', 'bolt', 'spiral', 'circle', 'star'];

// ── 物語の流れ ── A は冒険エンジン（adv.js）
export async function run(A) {
  const S = A.save, step = async (id, fn) => { if (S.done[id]) return; S.now = id; A.store(); await fn(); S.done[id] = 1; A.store(); };
  A.follow('chiyo', true); for (const [k, t] of [['ice', 'pond'], ['bolt', 'tree'], ['wind', 'wind'], ['moon', 'moon'], ['star', 'crater'], ['village', 'village']]) if (S.done[k]) A.restore(t, true); if (S.done.end) A.restore('tower', true);
  A.time(S.done.end ? .93 : S.done.star ? .62 : S.done.moon ? .56 : S.done.night ? .5 : S.done.ice || S.done.bolt || S.done.wind ? .2 : .04, true);
  A.npc('koharu').place(-8.9, 55.4, 2.3); A.npc('shizuku').place(-54.6, 101.6, 2.5); A.npc('tokiwa').place(65.5, 113.5, -2.2); A.npc('subaru').place(S.done.defend ? 6 : 55, S.done.defend ? 228 : 189, 2.8); if (S.done.end) A.npc('yosuga').place(4, 70, .4);
  for (const id of S.known) A.know(id, true);

  await step('wake', async () => { A.warp(0, .6, 0); await A.wait(.6); A.banner('宵ノ浮島', '色をなくした島'); await A.wait(2.2); await A.talk(TALK.wake); A.tip('move'); });
  await step('tri', async () => { A.goal('m', '赤い鳥居をめざす', 2, 24); await A.near(2, 24, 6); await A.talk(TALK.mitate); A.goal('m', '光のかけらが重なる向きをさがす', 1.5, 27); await A.mitate('tri', 1.5, 27, .06); await A.talk(TALK.tri); });
  await step('lamp', async () => { A.goal('m', '灯籠に、焔を灯す', 3.2, 44); A.tip('cast'); await A.until(() => A.lit(1)); await A.talk(TALK.lamp); });
  await step('foes', async () => { A.goal('m', '忘れられた願いを、空へ還す', 0, 54); await A.near(0, 52, 8); await A.talk(TALK.foes); A.tip('charge'); await A.fight('妖', 0, 58, 'crane crane crane', ['tri']); await A.talk(TALK.after); });
  await step('village', async () => { A.goal('m', '里の茶屋へ行く', -8, 57); await A.meet('koharu'); await A.talk(TALK.village); A.banner('宵ノ里', '色がかえってきた'); });

  const ice = step('ice', async () => {
    A.goal('ice', '鏡ヶ池：巫女のシズクに会う', -54.6, 101.6); await A.meet('shizuku'); await A.talk(TALK.ice); A.goal('ice', '鏡ヶ池：紋のかけらを見立てる', -51, 107); await A.mitate('sq', -51, 107, -1.3); await A.talk(TALK.ice2);
    A.goal('ice', '鏡ヶ池：池を凍らせて、中の島へわたる', -70, 112); await A.until(() => A.frozen()); A.keepIce(true); await A.near(-70, 113.5, 4.2); await A.fight('氷甲の兜', -70, 122, 'kabuto*** crane crane', ['sq', 'tri'], '氷甲の兜'); A.restore('pond'); await A.wait(1.6); A.npc('shizuku').place(-66.5, 113, 1.4); await A.talk(TALK.ice3); A.ally('shizuku'); A.unlist('ice');
  });
  const bolt = step('bolt', async () => {
    A.goal('bolt', '千年杉：工匠のトキワに会う', 65.5, 113.5); await A.meet('tokiwa'); await A.talk(TALK.bolt); A.goal('bolt', '千年杉：紋のかけらを見立てる', 70, 100); await A.mitate('bolt', 70, 100, .5); await A.talk(TALK.bolt2);
    A.goal('bolt', '千年杉：三本の避雷針に、三十秒で雷を落とす', 80, 100); await A.rods([[84, 101], [95, 118], [80, 131]], 30); await A.fight('迷い狐の群れ', 74, 106, 'fox* fox* fox* fox**', ['bolt', 'tri'], '迷い狐の長'); A.restore('tree'); await A.wait(1.6); A.npc('tokiwa').place(71, 109, -2.4); await A.talk(TALK.bolt3); A.ally('tokiwa'); A.unlist('bolt');
  });
  const wind = step('wind', async () => {
    A.goal('wind', '風車の丘：昼寝している人を起こす', 55, 189); await A.meet('subaru'); await A.talk(TALK.wind); A.goal('wind', '風車の丘：紋のかけらを見立てる', 66, 184); await A.mitate('spiral', 66, 184, .15); await A.talk(TALK.wind2);
    A.goal('wind', '風車の丘：風に乗って、浮島から望遠鏡の玉を取ってくる', 88, 214, 19); A.tip('glide'); await A.item(88, 214, 19, '望遠鏡の玉'); await A.fight('浮島の番', 88, 214, 'shuriken* crane* shuriken*', ['spiral', 'tri']); A.restore('wind'); A.goal('wind', '風車の丘：玉をスバルに届ける', 55, 189); await A.meet('subaru'); await A.talk(TALK.wind3); A.ally('subaru'); A.unlist('wind');
  });
  await Promise.all([ice, bolt, wind]);

  await step('night', async () => { A.goal('m', '里へもどる', 0, 66); await A.near(0, 66, 12); await A.talk(TALK.night); A.banner('墨の刻', '灯のない場所を、歩くな'); });
  await step('moon', async () => { A.time(.5); A.hunt(true); A.goal('m', '灯籠を灯しながら、月隠れの社へ', -60, 184); await A.near(-60, 184, 7); await A.talk(TALK.moon); A.goal('m', '影が来るまえに、紋を見立てる', -62, 188); await A.mitate('circle', -62, 188, 0); A.hunt(false); await A.talk(TALK.moon2); A.restore('moon'); A.time(.56); A.banner('月隠れの社', '月が、島を見ている'); });
  await step('defend', async () => { A.goal('m', '星見台を守りに行く（灯籠から飛べる）', 0, 6); A.tip('map'); await A.near(0, 4, 7); await A.talk(TALK.defend); for (; ;) { if (await A.defence(4)) break; A.toast('もう一度、守りぬこう'); } A.npc('subaru').place(2.2, 3.2, 2.9); await A.talk(TALK.defend2); });
  await step('star', async () => { A.npc('subaru').place(6, 228, 2.8); A.goal('m', '北の、星墜ちの窪へ', 4, 230); await A.near(4, 229, 7); await A.talk(TALK.star); A.goal('m', '最後の紋を見立てる', 2, 227); await A.mitate('star', 2, 227, 0); A.restore('crater'); A.time(.62); for (const [k, x, z] of [['koharu', -1.5, 231], ['shizuku', -3.4, 230], ['tokiwa', 8, 231]]) A.npc(k).place(x, z, 2.9); await A.talk(TALK.star2); });
  await step('tower', async () => { A.goal('m', '墨染の塔へ', 0, 136); A.preload(); await A.near(0, 137, 7); await A.talk(TALK.tower, { stage: () => { A.npc('yosuga').place(0, 141, Math.PI); } }); await A.boss(); await A.crane(); await A.talk(TALK.last); });
  await step('end', async () => { await A.crane(); A.preload(); S.end = await A.choose(); if (S.end === 'heart') for (const [k, x, z] of [['koharu', -2.4, 134], ['shizuku', -3.6, 136], ['tokiwa', 3.4, 134], ['subaru', 4.6, 136]]) A.npc(k).place(x, z, .2); A.time(S.end === 'circle' ? .8 : .93); A.restore('tower'); await A.talk(TALK[{ spiral: 'endSpiral', circle: 'endCircle', heart: 'endHeart' }[S.end]]); await A.finale(S.end, () => A.talk(TALK.happy)); A.npc('koharu').place(-8.9, 55.4, 2.3); A.npc('shizuku').place(-66.5, 113, 1.4); A.npc('tokiwa').place(71, 109, -2.4); A.npc('subaru').place(55, 189, 2.8); A.npc('yosuga').place(4, 70, .4); await A.talk(TALK.free); A.toast('いっしょに歩く姿は「人びと」で選べます'); });
  A.unlist('m'); A.goal('m', () => `短冊をさがす（${Object.keys(S.slips).length} / ${SLIPS.length}）`);
}
