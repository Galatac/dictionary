(() => {
  const vowels = {
    // Welsh voice cues for IPA Reader only.
    cy: {a:['a','ɑː'], e:['ɛ','eː'], i:['ɪ','iː'], o:['ɔ','oː'], u:['ʊ','uː']},
    // General Australian cues, with the backed vowel of pool before l.
    en: {a:['æ','ɐː'], e:['e','eː'], i:['ɪ','iː'], o:['ɔ','oː'], u:['ʊ','uː']},
    fr: {a:['a','aː'], e:['ɛ','eː'], i:['i','iː'], o:['ɔ','oː'], u:['u','uː']},
    gl: {a:['a','aː'], e:['e','eː'], i:['i','iː'], o:['o','oː'], u:['u','uː']}
  };
  const diphthongs = {
    cy: {ai:'ai',ei:'ɛi',oi:'ɔi',ui:'ʊi'},
    en: {ai:'ɑe',ei:'æɪ',oi:'oɪ',ui:'uːj'},
    fr: {ai:'aːj',ei:'eːj',oi:'oːj',ui:'uːj'},
    gl: {ai:'aːj',ei:'eːj',oi:'oːj',ui:'uːj'}
  };
  const shortWords = new Set(['mi','ti','si','ni','swi','ma','o','u']);
  // Exceptional vowel sequences and lexical stress overrides.
  const possessives = {
    io:['iː','.','oː'], sio:['s','iː','.','oː'],
    isie:['i','.','s','i','.','ˈ','eː']
  };

  const base = s => s.normalize('NFD').replace(/\u0302/g,'');
  const isVowel = s => /^[aeiou]$/.test(base(s));
  function tokenize(word) {
    const chars = word.match(/ng|gw|[a-zâêîôû]/g) || [];
    const tokens = [];
    for (let i=0; i<chars.length; i++) {
      const c=chars[i], next=chars[i+1] || '', prev=chars[i-1] || '';
      if (c==='i' && isVowel(next) && (!prev || isVowel(prev))) {
        tokens.push({s:'j',v:false});
      } else if (isVowel(c)) {
        if (/^[aeou]$/.test(base(c)) && next==='i' && !isVowel(chars[i+2] || '')) {
          tokens.push({s:base(c)+'i',v:true,d:true,marked:c!==base(c)}); i++;
        } else tokens.push({s:base(c),v:true,marked:c!==base(c)});
      } else tokens.push({s:c,v:false});
    }
    return tokens;
  }
  // Final stress beyond ice and ici is inferred by analogy for possessives.
  const finalStressWords = new Set(['imi','iti','ice','isi','ici','ini','iswi','ate']);
  let headwords;
  let lookupStatus = '';
  let started = false;

  async function loadHeadwords() {
    started = true;
    lookupStatus = 'Checking word endings. Showing ordinary pronunciation until the dictionary loads.';
    try {
      const {rows, status} = await loadDictionary();
      headwords = new Set();
      for (const [entry] of rows) {
        const word = entry.trim().normalize('NFC').toLowerCase();
        if (endingOf(word)) headwords.add(word);
      }
      lookupStatus = status;
    } catch {
      lookupStatus = 'Dictionary unavailable. Use pronunciation options to mark plurals or future verbs.';
    }
    update();
  }

  function endingOf(word) {
    if (word.length > 2 && word.endsWith('si')) return 'future';
    if (word.length > 1 && word.endsWith('e')) return 'plural';
    return null;
  }

  function transcribe(word, mode, form='auto', syllabify=false) {
    const lexical = (word==='o' && form==='possessive-o') ? ['oː'] : Object.hasOwn(possessives, word) && possessives[word];
    if (lexical) return lexical.map(x=>{
      if (x === '.' && !syllabify) return '';
      const v=x[0];
      return vowels[mode][v] && /^[aeiou]ː?$/.test(x) ? vowels[mode][v][x.endsWith('ː')?1:0] : x;
    }).join('');
    const t=tokenize(word), nuclei=[];
    t.forEach((x,i)=>{if(x.v)nuclei.push(i);});
    if (!nuclei.length) return word;
    const marked=nuclei.findIndex(i=>t[i].marked);
    const future = form === 'future';
    const plural = form === 'plural';
    const stress=marked>=0?marked:(future || finalStressWords.has(word))?nuclei.length-1:Math.max(0,nuclei.length-2);
    // Syllabify with the final intervocalic consonant as the next onset.
    // gw is a two-consonant cluster but remains together as an onset.
    const starts=nuclei.map((i,n)=>n===0?0:Math.max(nuclei[n-1]+1,i-(t[i-1]?.v?0:(word==='iswi' && n===1?2:1))));
    const open=nuclei.map((i,n)=>n===nuclei.length-1 ? i===t.length-1 && !plural : nuclei[n+1]-i<=2 && t[i+1]?.s!=='gw');
    const consonants={c:'k',ng:'ŋ',g:'ɡ',gw:'ɡw',r:mode==='en'?'ɹ':mode==='fr'?'ʁ':'r'};
    let n=0;
    return t.map((x,i)=>{
      const boundary = syllabify && i > 0 && starts.includes(i) ? '.' : '';
      const prefix = boundary + (nuclei.length > 1 && i === starts[stress] ? 'ˈ' : '');
      if(!x.v) return prefix+(consonants[x.s] || x.s);
      const k=n++;
      const adjacent=t[i+1]?.v===true;
      const regularLength = adjacent || (open[k] && (k === nuclei.length - 1 || open[k + 1]));
      const long = x.marked || (k === stress && !shortWords.has(word) &&
        (future || word === 'caraiat' || regularLength));
      return prefix+(x.d?diphthongs[mode][x.s]:vowels[mode][x.s][long?1:0]);
    }).join('');
  }

  const input = document.getElementById('galatac-text');
  const form = document.getElementById('galatac-form');
  const his = document.getElementById('possessive-o');
  const readerMode = document.getElementById('reader-mode');
  const readerLink = document.getElementById('reader-link');

  function updateReader(words, forms) {
    if (!words.length) {
      readerLink.removeAttribute('href');
      return;
    }
    const text = words.map(({0: word, index}) => {
      const ipa = transcribe(word, readerMode.value, forms.get(index), true);
      return '/' + ipa + '/';
    }).join(' ');
    readerLink.href = 'https://ipa-reader.com/?text=' + encodeURIComponent(text) + '&voice=Gwyneth';
  }

  function update() {
    const raw = input.value.normalize('NFC').trim().toLowerCase();
    const words = [...raw.matchAll(/[a-zâêîôû]+/g)];
    const override = ['plural', 'future'].includes(form.value);
    const target = override && words.findLast(([word]) => endingOf(word) === form.value);
    const forms = new Map();
    let needsLookup = false;
    for (const {0: word, index} of words) {
      if (his.checked && word === 'o') {
        forms.set(index, 'possessive-o');
      } else if (index === target?.index) {
        forms.set(index, form.value);
      } else if (form.value !== 'regular') {
        const ending = endingOf(word);
        if (!ending) continue;
        needsLookup = true;
        if (headwords && !headwords.has(base(word))) forms.set(index, ending);
      }
    }
    if (needsLookup && !started) loadHeadwords();
    document.getElementById('lookup-status').textContent = needsLookup ? lookupStatus : '';
    document.getElementById('target').textContent = override && raw
      ? target == null ? 'No matching ending.' : 'Applied to ' + target[0] + '.'
      : '';
    document.getElementById('readings').hidden = !words.length;
    updateReader(words, forms);
    for (const mode of ['gl', 'en', 'fr']) {
      const reading = raw.replace(/[a-zâêîôû]+/g, (word, index) => {
        return transcribe(word, mode, forms.get(index));
      });
      document.getElementById('ipa-' + mode).textContent = words.length ? '[' + reading + ']' : '';
    }
  }
  input.addEventListener('input', update);
  form.addEventListener('change', update);
  his.addEventListener('change', update);
  readerMode.addEventListener('change', update);
  update();
})();
