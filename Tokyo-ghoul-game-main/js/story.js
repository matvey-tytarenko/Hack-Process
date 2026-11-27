/* Сюжетный режим: по главе на каждый уровень, у гулей и у CCG своя история.
   Строка — [кто говорит, текст]. '' — рассказчик, 'me' — твой персонаж, иначе id персонажа/босса. */
window.STORY = {
  ru: {
    ghoul: {
      name: 'Красная луна над 20-м районом',
      chapters: [
        {
          title: 'Приглашение на ужин', desc: 'Гурман прислал приглашение на ужин. Главное блюдо — ты.', scene: 'restaurant',
          intro: [
            ['', 'Двадцатый район. Уже месяц по ночам пропадают люди, и CCG стягивает сюда следователей.'],
            ['', 'Под дверью — чёрный конверт с розой: «Ужин в твою честь. Главное блюдо — ты».'],
            ['tsukiyama', 'Bon soir! Я так долго ждал, чтобы попробовать тебя на вкус. Но сначала — закуски.'],
            ['qte', 'Слуги Гурмана бросаются со всех сторон — отбивайся!', 'mash'],
            ['me', 'Сначала разберусь с твоими слугами. Потом с тобой.']
          ],
          outro: [
            ['tsukiyama', 'Невероятно… Ты сильнее, чем я мечтал. Позволь служить тебе — пока что.'],
            ['', 'Уходя, Гурман шепчет: «Людей в районе убивал не я. Спроси у Кролика».']
          ]
        },
        {
          title: 'Кролик', desc: '«Антейку» разгромили, и Тоука думает, что это ты привёл CCG.', scene: 'cafe',
          intro: [
            ['', 'В «Антейку» пусто. На стойке — кровь и сломанная маска CCG.'],
            ['touka', 'Это ты привёл их сюда! Из-за тебя убили наших.'],
            ['me', 'Я никого не приводил. Кто-то нас подставил.'],
            ['qte', 'Тоука бросается первой — уклонись!', 'seq'],
            ['touka', 'Докажешь — если выживешь.']
          ],
          outro: [
            ['touka', 'Ладно… Следователи пахли не тобой. Они пахли ею.'],
            ['', 'Тоука бросает тебе прядь фиолетовых волос. Ты сразу узнаёшь этот запах.']
          ]
        },
        {
          title: 'Обжора', desc: 'Кто-то ест по пять человек за ночь. Так ест только Ризе.', scene: 'street',
          intro: [
            ['', 'Все говорили, что Ризе погибла. Но кто-то съедает по пять человек за ночь — так ест только она.'],
            ['rize', 'Скучал? Я оставила тебе немного. Совсем чуть-чуть.'],
            ['qte', 'Кагуне Ризе обвивает тебя — вырвись!', 'mash'],
            ['rize', 'Пусть CCG и гули грызут друг друга. Хаос — это так вкусно.']
          ],
          outro: [
            ['rize', 'Ха… ты всё-таки вырос. Но ты опоздал — они уже идут.'],
            ['', 'Небо краснеет. По рации CCG объявляют операцию «Красная луна» — зачистку всего района.']
          ]
        },
        {
          title: 'Кукла с косой', desc: 'CCG начинает операцию «Красная луна». Первым идёт Джузо.', scene: 'street',
          intro: [
            ['', 'Первым в район входит отряд Джузо Судзуи. Он улыбается и напевает песенку.'],
            ['juuzou', 'Ой, ты тот самый? Можно я тебя чуть-чуть порежу? Совсем чуть-чуть!'],
            ['qte', 'Коса Джейсон летит тебе в голову — уклонись!', 'seq'],
            ['me', 'Уходи, пока можешь.']
          ],
          outro: [
            ['juuzou', 'Ай-ай, нечестно… Ладно, дальше с тобой поиграет Арима-сан.'],
            ['', 'Улицы пустеют. Даже следователи отступают. Это значит одно — идёт Бог смерти.']
          ]
        },
        {
          title: 'Бог смерти', desc: 'Последний бой за район. Против тебя — Арима.', scene: 'redmoon',
          intro: [
            ['', 'Под красной луной стоит человек в белом плаще. В одной руке — IXA, в другой — Наруками.'],
            ['arima', 'Ты дошёл дальше остальных. Это ничего не меняет.'],
            ['qte', 'Наруками бьёт молнией — уходи в сторону!', 'seq'],
            ['me', 'Это мой район. Я не уйду.']
          ],
          outro: [
            ['arima', '…Значит, ты и есть тот, кого я ждал.'],
            ['', 'Арима опускает куинке и исчезает в тумане. Красная луна гаснет. Район твой — но ночь не кончается.']
          ]
        },
        {
          title: 'Одноглазая сова', desc: '«Аогири» захватили 11-й район. Ямори забрал друга, а за всем этим стоит Сова.', scene: 'redmoon',
          intro: [
            ['', 'Одиннадцатый район. «Аогири» выбили оттуда CCG за одну ночь. На улицах — только их маски.'],
            ['', 'Говорят, ими командует Одноглазая сова — гуль, которого двадцать лет не может поймать даже Бог смерти.'],
            ['', 'А вчера Ямори утащил на свою базу твоего друга.'],
            ['yamori', 'О, новенький. Скажи-ка, сколько будет тысяча минус семь?'],
            ['me', 'Мне всё равно. Отдай того, кого ты забрал.'],
            ['qte', 'Ямори бросается вперёд — уходи!', 'seq'],
            ['yamori', 'Тогда ты станешь моей новой игрушкой.']
          ],
          mid: [
            ['', 'Ямори падает на бетон. Где-то наверху кто-то медленно хлопает в ладоши.'],
            ['eto', 'Браво! Джейсон был моим самым злым псом, а ты сломал его за одну ночь.'],
            ['me', 'Ты и есть Сова?'],
            ['eto', 'Сова, писательница, сказочница — как тебе больше нравится. Давай посмотрим, чем кончится твоя история.'],
            ['qte', 'Сова обрушивает кагуне с крыши — бей без остановки!', 'mash']
          ],
          outro: [
            ['eto', 'Ха… ха-ха! Отлично. Ты мне ещё пригодишься, малыш.'],
            ['', 'Сова растворяется в дыму. Одиннадцатый район горит, но «Аогири» отступают. Твой друг жив — а где-то вдалеке ещё слышен её смех.']
          ]
        },
        {
          title: 'Чёрный кролик', desc: 'Аято пришёл за сестрой. Защити раненую Тоуку, пока «Аогири» штурмуют «Антейку».', scene: 'cafe',
          intro: [
            ['', 'Ночь после облавы. В «Антейку» свет горит только на кухне: Тоука ранена и не может встать.'],
            ['', 'В дверь стучат. На пороге — «Аогири» в масках кроликов.'],
            ['ayato', 'Сестрёнка, опять возишься с людьми? Я пришёл забрать тебя туда, где тебе место.'],
            ['me', 'Она никуда не пойдёт.'],
            ['qte', 'Аято бросает залп кагуне — прикрой Тоуку!', 'seq'],
            ['ayato', 'Тогда сначала я сломаю тебя.']
          ],
          outro: [
            ['ayato', 'Тц… Ты ещё пожалеешь, что встал между нами.'],
            ['', 'Аято уходит по крышам. Тоука держится за плечо и впервые за ночь улыбается.']
          ]
        },
        {
          title: 'Змей', desc: 'Университет Камии оцеплен CCG. Проберись мимо патрулей — внутри ждёт Нишики.', scene: 'street',
          intro: [
            ['', 'Кампус Камии. CCG ищет здесь гуля, который ест студентов, и оцепили всё.'],
            ['', 'Говорят, это Нишики Нишио — Змей. И он знает, кто ты.'],
            ['', 'Иди тихо. Охранники видят только то, что в свете их фонаря, — их можно снять со спины.'],
            ['nishiki', 'Сэмпай пришёл в гости? Отлично. Здесь моя территория.'],
            ['qte', 'Змей бросается из темноты — уходи!', 'seq']
          ],
          outro: [
            ['', 'Нишики лежит у стены и смеётся сквозь кровь.'],
            ['nishiki', 'Ну давай, добей. Ты же гуль, как и я.'],
            ['choice', 'Что сделать с Нишики?', 'Пощадить', 'Добить']
          ],
          choiceA: [
            ['nishiki', '…Странный ты. Ладно. Я тебе должен.'],
            ['', 'Нишики уходит, хромая. Потом он ещё не раз прикроет тебе спину. (+40 RC-клеток)']
          ],
          choiceB: [
            ['', 'Ты бьёшь — но Змей в последний миг уползает в тень. Район запомнит, кто здесь сильнее. (+6 трофеев)']
          ]
        }
      ]
    },
    ccg: {
      name: 'Дело Одноглазого',
      chapters: [
        {
          title: 'Гурман', desc: 'Тридцать пропавших. Первый след ведёт в ресторан Гурмана.', scene: 'restaurant',
          intro: [
            ['', 'Отдел CCG, 20-й район. На столе — тридцать дел о пропавших людях.'],
            ['', 'Приказ начальства: «Начни с ресторана, где подают странное мясо».'],
            ['qte', 'Официанты-гули окружают тебя — отбивайся!', 'mash'],
            ['tsukiyama', 'Следователь на моём ужине? Как пикантно! Вы будете десертом.']
          ],
          outro: [
            ['tsukiyama', 'Вы жестоки… Но людей ел не я — я лишь ценитель. Ищите Кролика.'],
            ['', 'Цукияма уходит через окно. В деле появляется новая запись: «Кролик».']
          ]
        },
        {
          title: 'Охота на Кролика', desc: 'Убиты двое следователей. Свидетели видели маску кролика.', scene: 'street',
          intro: [
            ['', 'Двое следователей найдены мёртвыми. Свидетели видели девушку в маске кролика.'],
            ['touka', 'Вы пришли в наш дом с оружием. Не ждите пощады.'],
            ['qte', 'Кролик прыгает с крыши — увернись!', 'seq'],
            ['me', 'Мне нужен тот, кто убивает людей. Если это не ты — отойди.']
          ],
          outro: [
            ['touka', 'Людей ем не я… Это она. Она вернулась.'],
            ['', 'Кровь с мест преступлений совпадает с гулем, которого считали мёртвым, — Ризе Камиширо.']
          ]
        },
        {
          title: 'Обжора', desc: 'Кровь с мест преступлений принадлежит Ризе — гулю, которую считали мёртвой.', scene: 'street',
          intro: [
            ['rize', 'Новенький следователь? Ты пахнешь страхом. Обожаю этот вкус.'],
            ['qte', 'Щупальца Ризе обвивают руку — вырвись!', 'mash'],
            ['me', 'Ризе Камиширо. Ты арестована — или уничтожена.']
          ],
          outro: [
            ['rize', 'Глупый… Я лишь закуска. Главное блюдо — Одноглазый. Его сделали из меня, знаешь?'],
            ['', 'В архиве — пустая папка. На фото — юноша с белыми волосами и одним красным глазом. Кен Канеки.']
          ]
        },
        {
          title: 'Одноглазый', desc: 'Канеки защищает последних гулей района.', scene: 'street',
          intro: [
            ['', 'Канеки защищает последних гулей района. Он не нападает первым.'],
            ['kaneki', 'Уходи. Я больше не хочу никого убивать.'],
            ['qte', 'Канеки бьёт кагуне — парируй!', 'seq'],
            ['me', 'Тогда сдайся.']
          ],
          outro: [
            ['kaneki', 'Ты не понимаешь… Если я проиграю, проснётся он.'],
            ['', 'Канеки хватается за голову. Кагуне трещит и растёт. Над районом поднимается красная луна.']
          ]
        },
        {
          title: 'Красная луна', desc: 'Сороконожка проснулась. Останови Одноглазого.', scene: 'redmoon',
          intro: [
            ['', 'То, что было Канеки, больше не говорит. Сороконожка внутри него голодна.'],
            ['eyepatch', '…Тысяча минус семь… девятьсот девяносто три…'],
            ['qte', 'Сороконожка кричит, земля дрожит — устой на ногах!', 'mash'],
            ['me', 'Если не я — то никто.']
          ],
          outro: [
            ['', 'Кагуне рассыпается. Канеки лежит без сознания — снова похожий на обычного студента.'],
            ['', 'Начальство требует отчёт. Ты пишешь одно слово: «Задержан». Дело закрыто. Почти.']
          ]
        },
        {
          title: 'Джейсон', desc: 'Играешь за Джузо. «Аогири» захватили 11-й район, а их командир носит имя твоей косы.', scene: 'street',
          intro: [
            ['', 'Одиннадцатый район захватило «Древо Аогири». Отряд CCG ведёт Джузо Судзуя.'],
            ['me', 'Говорят, там сидит гуль, которого зовут как мою косу. Джейсон. Ну нечестно же!'],
            ['', 'В заброшенном складе пахнет кровью. С потолка свисают цепи.'],
            ['yamori', 'Сколько будет тысяча минус семь? Не знаешь? Я научу. Медленно.'],
            ['qte', 'Ямори бросается с цепями — уклонись!', 'seq'],
            ['me', 'Я тоже умею считать. И резать — тоже.']
          ],
          outro: [
            ['yamori', '…Ты сломан не меньше меня, малыш.'],
            ['', 'Джузо вытирает косу и смеётся. В кармане у Ямори — записка с рисунком совы: «Бог смерти, приходи один».']
          ]
        },
        {
          title: 'Одноглазая сова', desc: 'Играешь за Ариму. Операция против Совы: у «Антейку» тебя ждёт Одноглазый, а за ним — сама Сова.', scene: 'redmoon',
          intro: [
            ['', 'Операция «Сова». Вся CCG стягивается к кофейне «Антейку» в 20-м районе.'],
            ['', 'Арима идёт по пустой улице один. Навстречу выходит парень в маске с одним глазом.'],
            ['eyepatch', 'Дальше вы не пройдёте. Это место — последнее, что у меня осталось.'],
            ['me', 'Ты — Одноглазый. Отойди.'],
            ['qte', 'Кагуне бьёт сразу с четырёх сторон — уходи!', 'seq'],
            ['eyepatch', 'Не отойду.']
          ],
          mid: [
            ['', 'Одноглазый падает на колени. Маска треснула пополам.'],
            ['', 'Небо над районом наливается красным. Над крышами поднимается огромная тень с одним глазом.'],
            ['eto', 'Не трогай его, Кишо. Этот мальчик — мой.'],
            ['me', 'Двадцать лет. Наконец-то ты вышла сама.'],
            ['qte', 'Сова падает с неба — бей без остановки!', 'mash']
          ],
          outro: [
            ['eto', 'Ха-ха… Ты всё такой же. Однажды тебя убьёт тот, кого ты сам вырастил.'],
            ['', 'Сова уходит в туман и уносит с собой Одноглазого. Арима опускает IXA. Операция окончена — но дело Совы ещё не закрыто.']
          ]
        },
        {
          title: 'Квинкс', desc: 'Вместе с Джузо спаси заложников. А потом останови Хайсе — его кагуне вышло из-под контроля.', scene: 'street',
          intro: [
            ['', 'Операция «Аукцион». Гули держат людей в клетках, а отряд Квинкс опоздал.'],
            ['juuzou', 'Я с тобой! Ты открывай клетки, а я порежу всех, кто полезет.'],
            ['', 'Подойди к клетке и стой рядом, пока она не откроется.'],
            ['haise', 'Первый отряд, я на месте… Подождите. Голова… Кто-то говорит у меня в голове…'],
            ['qte', 'Ринкаку Хайсе вырывается наружу — уходи!', 'seq']
          ],
          outro: [
            ['haise', '…Простите. Я снова Сасаки. Кажется.'],
            ['juuzou', 'Ха! Ты был страшнее Ямори. Пойдём есть сладкое.'],
            ['', 'Заложники спасены. Хайсе молча смотрит на свои руки и понимает: внутри него кто-то есть.']
          ]
        },
        {
          title: 'Голубка', desc: 'Играешь за Акиру Мадо. Кролик убила твоего отца. Догони её, пока она не скрылась.', scene: 'street',
          intro: [
            ['', 'Акира Мадо носит фамилию, которую гули боятся. Её отца убил Кролик.'],
            ['', 'Сегодня патруль заметил маску кролика у 20-го района.'],
            ['me', 'Не упущу. Ни на секунду.'],
            ['touka', 'Опять CCG? Сначала догони.'],
            ['qte', 'Кролик бросает перья — уклоняйся!', 'seq'],
            ['', 'Времени мало: если она уйдёт, второго шанса не будет.']
          ],
          outro: [
            ['touka', 'Ты… дочь того следователя, да? Он был сильным.'],
            ['me', 'Я сильнее.'],
            ['', 'Раненая Кролик уходит в туман. Акира опускает Амацу. Однажды они встретятся снова.']
          ]
        },
        {
          title: 'Арата', desc: 'Темно, Сова охотится на отряд. Добеги до точки эвакуации — а там Шинохару в броне Арата уже не узнать.', scene: 'redmoon',
          intro: [
            ['', 'Операция «Сова». Свет погас во всём районе. В темноте смеётся кто-то очень большой.'],
            ['eto', 'Бегите, бегите, голуби. Мне так нравится смотреть, как вы бежите.'],
            ['', 'Сову не ранить. Беги к точке эвакуации — там ждёт Шинохара.'],
            ['qte', 'Кагуне Совы падает рядом — прыгай!', 'seq']
          ],
          outro: [
            ['shinohara', '…Кх. Спасибо, что остановил. Броня Арата ест того, кто её носит.'],
            ['', 'Рассвет. Сова ушла. Шинохара снимает шлем — и впервые за ночь дышит сам.']
          ]
        }
      ]
    },
    sub: 'Ты сам и есть {n} — поэтому на встречу пришёл другой.'
  },
  en: {
    ghoul: {
      name: 'Red Moon over the 20th Ward',
      chapters: [
        {
          title: 'A Dinner Invitation', desc: 'The Gourmet sent a dinner invitation. You are the main course.', scene: 'restaurant',
          intro: [
            ['', 'The 20th Ward. For a month now people have been vanishing at night, and the CCG is pulling investigators in.'],
            ['', 'A black envelope with a rose under your door: “A dinner in your honour. The main course is you.”'],
            ['tsukiyama', 'Bon soir! I have waited so long to taste you. But first, the appetisers.'],
            ['qte', 'The Gourmet’s servants rush you from every side — fight them off!', 'mash'],
            ['me', 'I’ll deal with your servants first. Then with you.']
          ],
          outro: [
            ['tsukiyama', 'Incredible… You are stronger than I dreamed. Allow me to serve you — for now.'],
            ['', 'On his way out the Gourmet whispers: “I’m not the one killing people here. Ask the Rabbit.”']
          ]
        },
        {
          title: 'The Rabbit', desc: 'Anteiku was wrecked, and Touka thinks you brought the CCG.', scene: 'cafe',
          intro: [
            ['', 'Anteiku is empty. On the counter: blood and a broken CCG mask.'],
            ['touka', 'You led them here! Our people died because of you.'],
            ['me', 'I led no one. Someone set us up.'],
            ['qte', 'Touka strikes first — dodge!', 'seq'],
            ['touka', 'Prove it — if you survive.']
          ],
          outro: [
            ['touka', 'Fine… Those investigators didn’t smell of you. They smelled of her.'],
            ['', 'Touka tosses you a lock of purple hair. You know that scent at once.']
          ]
        },
        {
          title: 'The Binge Eater', desc: 'Someone eats five people a night. Only Rize eats like that.', scene: 'street',
          intro: [
            ['', 'Everyone said Rize was dead. But someone eats five people a night — only she eats like that.'],
            ['rize', 'Miss me? I saved you a little. Just a tiny bit.'],
            ['qte', 'Rize’s kagune wraps around you — break free!', 'mash'],
            ['rize', 'Let the CCG and the ghouls tear each other apart. Chaos tastes so good.']
          ],
          outro: [
            ['rize', 'Ha… you did grow up. But you’re too late — they’re already coming.'],
            ['', 'The sky turns red. CCG radios announce Operation Red Moon: a purge of the whole ward.']
          ]
        },
        {
          title: 'The Doll with the Scythe', desc: 'The CCG begins Operation Red Moon. Juuzou goes first.', scene: 'street',
          intro: [
            ['', 'Juuzou Suzuya’s squad enters the ward first. He smiles and hums a little song.'],
            ['juuzou', 'Ooh, are you the one? Can I cut you a little? Just a tiny bit!'],
            ['qte', 'The Jason scythe flies at your head — dodge!', 'seq'],
            ['me', 'Leave while you still can.']
          ],
          outro: [
            ['juuzou', 'Aww, no fair… Fine, Arima-san can play with you next.'],
            ['', 'The streets empty. Even the investigators pull back. That means one thing: the Reaper is coming.']
          ]
        },
        {
          title: 'The Reaper', desc: 'The last fight for the ward. Arima stands against you.', scene: 'redmoon',
          intro: [
            ['', 'Under the red moon stands a man in a white coat. IXA in one hand, Narukami in the other.'],
            ['arima', 'You came further than the others. It changes nothing.'],
            ['qte', 'Narukami strikes with lightning — sidestep!', 'seq'],
            ['me', 'This is my ward. I’m not leaving.']
          ],
          outro: [
            ['arima', '…So you are the one I was waiting for.'],
            ['', 'Arima lowers his quinque and vanishes into the fog. The red moon fades. The ward is yours — but the night never ends.']
          ]
        },
        {
          title: 'The One-Eyed Owl', desc: 'Aogiri took the 11th Ward. Yamori took your friend, and the Owl is behind it all.', scene: 'redmoon',
          intro: [
            ['', 'The 11th Ward. Aogiri drove the CCG out in a single night. Only their masks walk the streets now.'],
            ['', 'They say the One-Eyed Owl leads them: a ghoul even the Reaper hasn’t caught in twenty years.'],
            ['', 'And yesterday Yamori dragged your friend back to his base.'],
            ['yamori', 'Oh, a new one. Tell me, what’s a thousand minus seven?'],
            ['me', 'I don’t care. Give back the one you took.'],
            ['qte', 'Yamori lunges — get out of the way!', 'seq'],
            ['yamori', 'Then you’ll be my new toy.']
          ],
          mid: [
            ['', 'Yamori hits the concrete. Somewhere above, someone claps slowly.'],
            ['eto', 'Bravo! Jason was my nastiest dog, and you broke him in one night.'],
            ['me', 'So you’re the Owl?'],
            ['eto', 'Owl, writer, storyteller, whatever you like. Let’s see how your story ends.'],
            ['qte', 'The Owl brings her kagune down from the roof — strike without stopping!', 'mash']
          ],
          outro: [
            ['eto', 'Ha… ha-ha! Wonderful. You’ll be useful to me yet, little one.'],
            ['', 'The Owl dissolves into the smoke. The 11th Ward burns, but Aogiri falls back. Your friend is alive, and somewhere far off her laughter still echoes.']
          ]
        },
        {
          title: 'The Black Rabbit', desc: 'Ayato came for his sister. Protect the wounded Touka while Aogiri storms Anteiku.', scene: 'cafe',
          intro: [
            ['', 'The night after the raid. Only the kitchen light is on at Anteiku: Touka is wounded and can’t stand.'],
            ['', 'A knock at the door. Aogiri in rabbit masks.'],
            ['ayato', 'Sis, still playing with humans? I came to take you where you belong.'],
            ['me', 'She isn’t going anywhere.'],
            ['qte', 'Ayato fires a kagune volley — cover Touka!', 'seq'],
            ['ayato', 'Then I’ll break you first.']
          ],
          outro: [
            ['ayato', 'Tch… You’ll regret standing between us.'],
            ['', 'Ayato leaves across the rooftops. Touka holds her shoulder and smiles for the first time tonight.']
          ]
        },
        {
          title: 'The Snake', desc: 'The CCG has sealed off Kamii University. Slip past the patrols: Nishiki waits inside.', scene: 'street',
          intro: [
            ['', 'Kamii campus. The CCG is hunting a ghoul who eats students here, and everything is sealed off.'],
            ['', 'They say it’s Nishiki Nishio, the Snake. And he knows who you are.'],
            ['', 'Go quietly. Guards only see what their flashlight shows: you can take them down from behind.'],
            ['nishiki', 'Senpai came to visit? Great. This is my turf.'],
            ['qte', 'The Snake lunges out of the dark — get away!', 'seq']
          ],
          outro: [
            ['', 'Nishiki lies against the wall, laughing through the blood.'],
            ['nishiki', 'Go on, finish it. You’re a ghoul, same as me.'],
            ['choice', 'What do you do with Nishiki?', 'Spare him', 'Finish him']
          ],
          choiceA: [
            ['nishiki', '…You’re weird. Fine. I owe you one.'],
            ['', 'Nishiki limps away. He’ll have your back more than once after this. (+40 RC cells)']
          ],
          choiceB: [
            ['', 'You strike, but the Snake slips into the shadows at the last moment. The ward will remember who’s stronger. (+6 trophies)']
          ]
        }
      ]
    },
    ccg: {
      name: 'The Eyepatch Case',
      chapters: [
        {
          title: 'The Gourmet', desc: 'Thirty missing people. The first lead points to the Gourmet’s restaurant.', scene: 'restaurant',
          intro: [
            ['', 'CCG, 20th Ward office. Thirty missing-person files on the desk.'],
            ['', 'Orders from above: “Start with the restaurant that serves strange meat.”'],
            ['qte', 'Ghoul waiters surround you — fight them off!', 'mash'],
            ['tsukiyama', 'An investigator at my dinner? How piquant! You shall be dessert.']
          ],
          outro: [
            ['tsukiyama', 'How cruel… But I didn’t eat those people — I am merely a connoisseur. Look for the Rabbit.'],
            ['', 'Tsukiyama escapes through the window. A new entry appears in the file: “Rabbit”.']
          ]
        },
        {
          title: 'Hunting the Rabbit', desc: 'Two investigators killed. Witnesses saw a rabbit mask.', scene: 'street',
          intro: [
            ['', 'Two investigators found dead. Witnesses saw a girl in a rabbit mask.'],
            ['touka', 'You came into our home armed. Expect no mercy.'],
            ['qte', 'The Rabbit leaps from the roof — dodge!', 'seq'],
            ['me', 'I want whoever is killing people. If that isn’t you, step aside.']
          ],
          outro: [
            ['touka', 'It’s not me eating people… It’s her. She’s back.'],
            ['', 'The blood from the crime scenes matches a ghoul believed dead: Rize Kamishiro.']
          ]
        },
        {
          title: 'The Binge Eater', desc: 'The blood belongs to Rize — a ghoul believed dead.', scene: 'street',
          intro: [
            ['rize', 'A rookie investigator? You smell of fear. I love that taste.'],
            ['qte', 'Rize’s tentacles coil around your arm — break free!', 'mash'],
            ['me', 'Rize Kamishiro. You’re under arrest — or you’re finished.']
          ],
          outro: [
            ['rize', 'Silly… I’m only the appetiser. The main course is the Eyepatch. They made him out of me, you know?'],
            ['', 'An empty folder in the archive. In the photo: a young man with white hair and one red eye. Ken Kaneki.']
          ]
        },
        {
          title: 'The Eyepatch', desc: 'Kaneki protects the ward’s last ghouls.', scene: 'street',
          intro: [
            ['', 'Kaneki protects the ward’s last ghouls. He never strikes first.'],
            ['kaneki', 'Go away. I don’t want to kill anyone else.'],
            ['qte', 'Kaneki lashes out with his kagune — parry!', 'seq'],
            ['me', 'Then surrender.']
          ],
          outro: [
            ['kaneki', 'You don’t understand… If I lose, he wakes up.'],
            ['', 'Kaneki clutches his head. His kagune cracks and grows. A red moon rises over the ward.']
          ]
        },
        {
          title: 'Red Moon', desc: 'The centipede has woken. Stop the Eyepatch.', scene: 'redmoon',
          intro: [
            ['', 'What used to be Kaneki no longer speaks. The centipede inside him is hungry.'],
            ['eyepatch', '…A thousand minus seven… nine hundred ninety-three…'],
            ['qte', 'The centipede screams and the ground shakes — stay on your feet!', 'mash'],
            ['me', 'If not me, then no one.']
          ],
          outro: [
            ['', 'The kagune crumbles. Kaneki lies unconscious, looking like an ordinary student again.'],
            ['', 'Headquarters wants a report. You write one word: “Detained.” Case closed. Almost.']
          ]
        },
        {
          title: 'Jason', desc: 'You play as Juuzou. Aogiri took the 11th Ward, and their commander goes by your scythe’s name.', scene: 'street',
          intro: [
            ['', 'Aogiri Tree has seized the 11th Ward. Juuzou Suzuya leads the CCG squad.'],
            ['me', 'They say a ghoul in there goes by my scythe’s name. Jason. That’s not fair!'],
            ['', 'The abandoned warehouse reeks of blood. Chains hang from the ceiling.'],
            ['yamori', 'What’s a thousand minus seven? Don’t know? I’ll teach you. Slowly.'],
            ['qte', 'Yamori lunges with his chains — dodge!', 'seq'],
            ['me', 'I can count too. And cut.']
          ],
          outro: [
            ['yamori', '…You’re just as broken as me, kid.'],
            ['', 'Juuzou wipes his scythe and laughs. In Yamori’s pocket: a note with an owl drawn on it. “Reaper, come alone.”']
          ]
        },
        {
          title: 'The One-Eyed Owl', desc: 'You play as Arima. The Owl Suppression Operation: the Eyepatch waits at Anteiku, and behind him, the Owl herself.', scene: 'redmoon',
          intro: [
            ['', 'The Owl Suppression Operation. The whole CCG closes in on Anteiku café in the 20th Ward.'],
            ['', 'Arima walks down the empty street alone. A boy in a one-eyed mask steps out to meet him.'],
            ['eyepatch', 'You won’t get any further. This place is the last thing I have left.'],
            ['me', 'You’re the Eyepatch. Step aside.'],
            ['qte', 'Kagune strikes from four sides at once — get out!', 'seq'],
            ['eyepatch', 'I won’t.']
          ],
          mid: [
            ['', 'The Eyepatch drops to his knees. His mask is cracked in two.'],
            ['', 'The sky over the ward turns red. A huge one-eyed shadow rises over the rooftops.'],
            ['eto', 'Leave him alone, Kishou. That boy is mine.'],
            ['me', 'Twenty years. At last you came out yourself.'],
            ['qte', 'The Owl drops from the sky — strike without stopping!', 'mash']
          ],
          outro: [
            ['eto', 'Ha-ha… You haven’t changed. One day you’ll be killed by someone you raised yourself.'],
            ['', 'The Owl vanishes into the fog and takes the Eyepatch with her. Arima lowers IXA. The operation is over, but the Owl case isn’t closed yet.']
          ]
        },
        {
          title: 'Quinx', desc: 'Rescue the hostages with Juuzou. Then stop Haise: his kagune has gone out of control.', scene: 'street',
          intro: [
            ['', 'Operation Auction. Ghouls keep people in cages, and the Quinx squad is late.'],
            ['juuzou', 'I’m with you! You open the cages, I’ll slice anyone who gets close.'],
            ['', 'Stand by a cage until it opens.'],
            ['haise', 'Squad one, I’m in position… Wait. My head… Someone is talking inside my head…'],
            ['qte', 'Haise’s rinkaku bursts out — get away!', 'seq']
          ],
          outro: [
            ['haise', '…Sorry. I’m Sasaki again. I think.'],
            ['juuzou', 'Ha! You were scarier than Yamori. Let’s go eat something sweet.'],
            ['', 'The hostages are safe. Haise stares at his hands and understands: someone lives inside him.']
          ]
        },
        {
          title: 'The Dove', desc: 'You play as Akira Mado. The Rabbit killed your father. Catch her before she vanishes.', scene: 'street',
          intro: [
            ['', 'Akira Mado carries a name ghouls fear. Her father was killed by the Rabbit.'],
            ['', 'Tonight a patrol spotted a rabbit mask near the 20th Ward.'],
            ['me', 'I won’t lose her. Not for a second.'],
            ['touka', 'CCG again? Catch me first.'],
            ['qte', 'The Rabbit throws feathers — dodge!', 'seq'],
            ['', 'Time is short: if she gets away, there won’t be a second chance.']
          ],
          outro: [
            ['touka', 'You’re… that investigator’s daughter, right? He was strong.'],
            ['me', 'I’m stronger.'],
            ['', 'The wounded Rabbit slips into the fog. Akira lowers Amatsu. One day they’ll meet again.']
          ]
        },
        {
          title: 'Arata', desc: 'Darkness, and the Owl is hunting the squad. Reach the evacuation point, where Shinohara in the Arata armour is no longer himself.', scene: 'redmoon',
          intro: [
            ['', 'The Owl Suppression Operation. The lights went out across the ward. Something very large laughs in the dark.'],
            ['eto', 'Run, run, little doves. I love watching you run.'],
            ['', 'The Owl can’t be hurt. Run to the evacuation point: Shinohara is waiting there.'],
            ['qte', 'The Owl’s kagune slams down nearby — jump!', 'seq']
          ],
          outro: [
            ['shinohara', '…Ugh. Thanks for stopping me. The Arata armour eats whoever wears it.'],
            ['', 'Dawn. The Owl is gone. Shinohara takes off the helmet and, for the first time tonight, breathes on his own.']
          ]
        }
      ]
    },
    sub: 'You are {n} yourself, so someone else comes to meet you instead.'
  }
};
