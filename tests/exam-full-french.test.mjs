import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFrenchExam as build,frenchExamSpecs as specs} from '../src/data/examFullFrench.ts';
const papers=e=>Array.from({length:25},(_,i)=>build(e,'french',i+1));
const at=(p,n)=>p[n-1];
const choices=t=>[...t.prompt.matchAll(/^([1-9])\) (.+)$/gm)].map(x=>x[2]);
const numbered=t=>[...t.prompt.matchAll(/^([1-9])\. (.+)$/gm)].map(x=>x[2]);
const selected=t=>choices(t)[Number(t.correctAnswer)-1];
const matchAnswers=t=>[...t.correctAnswer].map(k=>numbered(t)[Number(k)-1]);
const words=s=>s.trim().split(/\s+/).filter(w=>/[\p{L}\p{N}]/u.test(w)).length;
const asciiSvg=s=>assert.doesNotMatch(s,/<script|<foreignObject|\bhref\s*=|<image\s/i);
const wrap=(a,i)=>a[((i%a.length)+a.length)%a.length];

for(const e of ['ege','oge'])test(e+': 25 structurally complete French papers with every position unique, official maxima and manual splits',()=>{
 const ps=papers(e),s=specs[e+':french'],is=e==='ege',written=is?38:35,total=is?42:38;
 const special=is?{1:2,2:3,10:3,11:2,37:6,38:14,39:1,40:4,41:5,42:10}:{5:5,12:6,35:10,36:2,37:6,38:7};
 assert.equal(s.durationMinutes,is?207:135);assert.equal(s.part1Count,written);assert.equal(s.part2Start,written+1);
 assert.match(s.sourceUrl,new RegExp('/2027/fya_'+(is?11:9)+'_2027\\.zip$'));
 for(const [j,p] of ps.entries()){
  assert.deepEqual(p,build(e,'french',j+1));
  assert.equal(p.length,total);assert.deepEqual(p.map(x=>x.taskNumber),Array.from({length:total},(_,i)=>i+1));
  assert.equal(p.reduce((a,t)=>a+t.maxPoints,0),is?82:68);
  assert.equal(p.filter(t=>t.part===1).length,written);
  assert.equal(p.slice(written).reduce((a,t)=>a+t.maxPoints,0),is?20:15);
  assert.equal(p.filter(t=>t.correctAnswer===null).length,is?6:4);
  assert.deepEqual(p.filter(t=>t.scoring==='positional').map(t=>[t.taskNumber,t.maxPoints]),is?[[1,2],[2,3],[10,3],[11,2]]:[[5,5],[12,6]]);
  for(const t of p){
   assert.equal(t.maxPoints,special[t.taskNumber]??1);
   assert.ok(t.prompt.length>=20&&t.solutionText.length>=20);
   assert.doesNotMatch(t.prompt+t.solutionText+(t.audioText??''),/undefined|\[object Object\]/);
   if(t.correctAnswer===null){assert.ok(t.manualReason&&t.taskNumber>=(is?37:35));}
   else{assert.ok(t.correctAnswer.normalize('NFC')===t.correctAnswer);if(t.options){assert.ok(t.options.includes(t.correctAnswer));assert.equal(new Set(t.options).size,t.options.length);}}
   if(t.audioText)assert.equal(t.audioLocale,'fr-FR');
   if(t.illustrationSvg)asciiSvg(t.illustrationSvg);
  }
  if(is){assert.ok(p.slice(0,9).every(t=>t.audioText));for(const t of p.slice(2,9))assert.equal(choices(t).length,3);for(const t of p.slice(11,18))assert.equal(choices(t).length,4);}
  else{assert.ok(p.slice(0,11).every(t=>t.audioText));for(const t of p.slice(0,4))assert.equal(choices(t).length,3);}
 }
 // Not merely the serialized task number or a variant label: verify actual prompt,
 // recording and illustration change; the target stem itself is checked below.
 for(let i=0;i<total;i++)assert.equal(new Set(ps.map(p=>p[i].prompt+'\n'+(p[i].audioText??'')+'\n'+(p[i].illustrationSvg??''))).size,25,`${e} repeated slot ${i+1}`);
});

// Independently reviewed title/question map; every matching key is derived from the
// printed option order, not a stored digit key. Source rotation is independently verified.
const headings=['Éclairer le retour, pas seulement le départ','Moins de déchets, des choix conservés','Un spectacle qui tient dans un véhicule','Jardiner au rythme du vent','Des voix différentes, une même expression','Choisir l’outil avant de l’emprunter','Deux cartes qui n’ont pas tout en commun','Des plantes à reconnaître autrement','Aider sans jouer à la place','Le bon film au bon moment','Des histoires à choisir sans les connaître','À la même altitude, des neiges différentes','Reconnaître les céréales avant le repas','Des explications à deux hauteurs','Reconnaître une pâte plutôt que suivre un chronomètre','Un petit détour pour rejoindre le groupe','Écouter les rythmes séparés avant de les associer','Des recommandations qui portent une date','Réemployer le papier sans exposer de renseignements','Orienter la carte avant de lever les yeux','Choisir une plante pour son propre logement','Regarder un pont sous plusieurs angles','Changer une seule chose pour comprendre','Compter sans confondre les pièces','Observer le terrain par différents temps'];
const readingQuestions=['Pourquoi le contrôle initial des vélos ne rassurait-il pas les cyclistes ?','Comment le collège a-t-il pris en compte les besoins alimentaires ?','Que devait changer la compagnie pour jouer dans différentes cours ?','Pourquoi l’arrosage identique ne convenait-il pas à tous les bacs ?','Pourquoi les animateurs ont-ils prévu deux conditions d’écoute ?','Que manquait-il aux premières photographies des outils ?','Comment les élèves ont-ils trouvé des repères communs fiables ?','Comment la guide a-t-elle évité de présenter des odeurs trompeuses ?','Comment les animateurs ont-ils rendu les débutants plus autonomes ?','Pourquoi l’association a-t-elle déplacé l’heure de début ?','Pourquoi les lecteurs choisissaient-ils souvent les mêmes titres ?','Quels autres facteurs fallait-il observer pour interpréter les différences de neige ?','Qu’est-ce qui a permis aux élèves de comparer les petits grains ?','Pourquoi un simple déplacement des panneaux n’a-t-il pas suffi ?','Qu’est-ce que les élèves devaient observer pour savoir quand arrêter de mélanger ?','Pourquoi la longueur d’un parcours ne suffisait-elle pas à orienter les participants ?','Comment la professeure a-t-elle montré l’effet de la superposition des sons ?','Quel changement a aidé les voyageurs à éviter une promenade inaccessible ?','Comment le groupe a-t-il distingué les documents réutilisables ?','Qu’ont appris les visiteurs pour utiliser correctement la carte du ciel ?','Pourquoi les fiches d’une même espèce semblaient-elles contradictoires ?','Que devaient faire les élèves lorsqu’une partie du pont restait invisible ?','Pourquoi les premiers récipients ne comparaient-ils pas correctement les quantités de graines ?','Comment les bénévoles ont-ils évité de mélanger les petites pièces ?','Pourquoi les observations ont-elles été répétées après la pluie ?'];
const offsetAnswers=(pool,n,count)=>Array.from({length:count},(_,i)=>wrap(pool,n+i));
test('100 independently indexed matching groups have the right options, one unused option, and complete matching stimuli',()=>{
 for(let n=1;n<=25;n++){
  const e=build('ege','french',n),o=build('oge','french',n);
  for(const [task,pool,start,len] of [[at(e,1),headings,n,6],[at(e,10),headings,n+10,7],[at(o,5),headings,n+6,5],[at(o,12),readingQuestions,n+14,6]]){
   assert.deepEqual(matchAnswers(task),offsetAnswers(pool,start,len));
   assert.equal(new Set(numbered(task)).size,len+1);assert.equal(task.correctAnswer.length,len);
   const stimuli=task.audioText?[...task.audioText.matchAll(/^Personne [A-G]\./gm)]:[...task.prompt.matchAll(/^[A-G]\. .+/gm)];
   assert.equal(stimuli.length,len);assert.ok(stimuli.every(m=>m[0].length>5));
  }
 }
});

test('All shared audio/reading evidence and true/false/unknown keys keep independent factual roles',()=>{
 const inferential=['Une solution de secours ne remplace pas un essai dans les conditions du trajet.','La diminution des déchets doit être interprétée avec les conditions de participation.','La mobilité repose à la fois sur le matériel et l’adaptation au lieu.','Il faut évaluer l’économie d’eau en tenant compte de la santé des plantes.','Une réussite en environnement calme constitue une étape, pas la preuve que toute écoute réelle est maîtrisée.','L’outil le plus populaire n’est pas forcément adapté à la tâche de chacun.','Un écart entre cartes peut être une information historique, pas seulement une erreur à corriger.','Le but est de permettre une perception fidèle, pas d’obtenir les sensations les plus fortes.','Le progrès ne se confond pas avec le classement final du tournoi.','Modifier les conditions de projection peut éviter un achat qui n’aurait pas traité la cause principale.','Il faut donner suffisamment d’informations pour faciliter un choix sans dévoiler toute l’histoire.','Il faut signaler une limite de mesure au lieu de présenter une valeur incertaine comme exacte.','Le rapprochement de plusieurs indices est plus important que la seule mémorisation des mots.','Il faut examiner les effets d’une modification sur tous les visiteurs, même ceux qui n’étaient pas directement concernés.','Les repères de temps et l’observation servent des fonctions complémentaires.','Un itinéraire alternatif doit préserver la possibilité de participer à la sortie commune.','Isoler les éléments facilite ensuite la compréhension de leur combinaison.','Dater l’information permet de mieux l’utiliser sans promettre qu’elle restera toujours valable.','Le tri avant la distribution protège mieux que la consultation de chaque feuille par les élèves.','La possession d’un outil ne garantit pas la maîtrise du geste nécessaire pour l’utiliser.','Des conseils différents peuvent être justifiés par les conditions, même lorsqu’ils concernent une même espèce.','Afficher ce que l’on ignore rend la représentation plus honnête et plus vérifiable.','Une différence perçue ne révèle pas automatiquement sa cause lorsque plusieurs éléments varient.','Un inventaire fiable vérifie aussi l’identité des pièces, et pas uniquement leur quantité.','Ne pas observer un insecte lors d’une sortie ne prouve pas qu’il soit absent du terrain.'];
 function classify(statement,source){
  if(source.includes(statement))return '1';
  if(statement.includes('aucun problème inattendu')||statement.includes('n’a rien changé au dispositif'))return '2';
  assert.match(statement,/coût total|l’année précédente/);return '3';
 }
 for(let n=1;n<=25;n++){
  const p=build('ege','french',n),t=at(p,2);
  const claims=[...t.prompt.matchAll(/^[A-G]\. (.+)$/gm)].map(x=>x[1]);
  assert.equal(claims.length,7);assert.equal(claims.map(x=>classify(x,t.audioText)).join(''),t.correctAnswer);
  for(const [start,audio,offset] of [[3,true,n+9],[12,false,n+19]]){
   const group=p.slice(start-1,start+6),source=audio?group[0].audioText:group[0].prompt.split('\n\nQuel événement')[0];
   assert.ok(source.length>1500);
   let pos=-1;
   for(const q of group.slice(0,5)){const right=selected(q);assert.ok(source.includes(right));const found=source.indexOf(right);assert.ok(found>pos);pos=found;if(audio)assert.equal(q.audioText,source);else assert.ok(q.prompt.startsWith(source));}
   assert.equal(selected(group[5]),wrap(inferential,offset));assert.ok(group[5].solutionText.length>100);
   assert.match(selected(group[6]),/a ajusté sa démarche à partir d’un essai concret/);
  }
  const o=build('oge','french',n),g=o.slice(12,19),source=g[0].prompt.split('\n\n').slice(0,-1).join('\n\n');
  for(const q of g){assert.ok(q.prompt.startsWith(source));const claim=q.prompt.split('\n\n').at(-1).split('\n')[0];assert.equal(q.correctAnswer,classify(claim,source));}
 }
});

test('OGE four dialogues: solve each of the 25 original messages and all 150 form answers independently',()=>{
 const decisions=['Devant la poste','À onze heures','À la bibliothèque','D’un cahier','Dans une salle près du gymnase','Les chaussures','Demain matin','Entre dix et quinze ans','Le billet ou le code','À huit heures','Les ordinateurs','Ils visiteront un musée','Un petit pain','Inscrire son nom sur la liste','Dans le gymnase de l’école voisine','Un livre','Mercredi','Acheter des fruits','À Dijon','À dix-sept heures','La sculpture','Le chemin derrière l’école','Jeudi','Quatre euros','Des gants'];
 const genderMap={théâtre:'le',dessin:'le',jardinage:'le',cyclisme:'le',volley:'le',tennis:'le',bricolage:'le',badminton:'le',danse:'la',photographie:'la',céramique:'la',poterie:'la',lecture:'la',natation:'la',randonnée:'la',cuisine:'la',chorale:'la',course:'la',voile:'la',couture:'la'};
 for(let n=1;n<=25;n++){
  const p=build('oge','french',n);
  for(let j=0;j<4;j++)assert.equal(selected(at(p,j+1)),wrap(decisions,n+3+j));
  const form=p.slice(5,11),audio=form[0].audioText;
  assert.ok(form.every(t=>t.audioText===audio));
  const captures=[/Participant : À ([\p{L}-]+),/u,/Participant : En ([\p{L}]+)\./u,/J’ai ([\p{L}-]+) ans/u,/je joue (?:du |de la |de l’)([\p{L}]+)\./u,/activité préférée, c’est (?:le |la |l’)([\p{L}]+)\./u,/rendez-vous (?:au |à la |à l’)([\p{L}]+)\./u];
  assert.deepEqual(captures.map(rx=>audio.match(rx)?.[1]),form.map(q=>q.correctAnswer));
  assert.doesNotMatch(audio,/la théâtre|la dessin|la jardinage|la cyclisme/);
  const match=audio.match(/activité préférée, c’est (le |la |l’)([\p{L}]+)\./u);
  if(genderMap[match[2]])assert.equal(match[1].trim(),genderMap[match[2]]);
 }
});

test('All 25 EGE structural-semantic groups: six unique grammatical roles in a connected text',()=>{
 for(const p of papers('ege')){
  const t=at(p,11),parts=matchAnswers(t);
  assert.equal(parts.length,6);assert.equal(new Set(parts).size,6);
  assert.equal(numbered(t).length,7);
  assert.match(parts[0],/^(préserver|réserver|offrir|montrer|éviter|faire|expliquer|permettre|comparer|rendre|donner|aider|limiter|encourager|apprendre|découvrir|présenter)\s/);
  assert.match(parts[1],/^aux /);assert.match(parts[2],/^(qui|que|dont) /);
  assert.doesNotMatch(parts[3],/^que /);assert.match(parts[4],/^de celui /);assert.match(parts[5],/^que /);
  const full=t.prompt.replace(/\[([A-F])\]/g,(_,letter)=>parts[letter.charCodeAt(0)-65]);assert.doesNotMatch(full,/\[[A-F]\]/);
 }
});

// Human-readable independent answer sheet indexed by the decisive beginning of
// each sentence. Every anthology row is exercised across the rotating papers.
const answers=[
 ['Nous sommes arrivés','fermé'],['Il n’était pas','allé'],['Marie, qui','venue'],['Les deux chaises','placées'],['Les petits','chevaux'],['À l’époque','habitions'],['C’est moi','écrit'],['Elles sont','parties'],['Les jeunes filles','arrivées'],['Aujourd’hui, comme','achète'],['En ce moment','cherchons'],['Les premiers résultats','définitifs'],['Le mois prochain','aurez'],['Hier, j’ai','reçu'],['Il faut que','sois'],['Avant son voyage','lu'],['C’est à nous','nôtres'],['Le gardien souhaite','ferment'],['Si j’avais mieux','pris'],['Depuis ce matin','mis'],['Nous devons','remplir'],['Ce sont des questions','importantes'],['La porte est restée','ouverte'],['Elles se sont','levées'],['On cherche','nouvelles'],['Les données sont désormais','meilleures'],['Le premier jour','appris'],['Ce matin les invités','enlevé'],['Elle est certaine','cachées'],['Paul a','sorti'],['L’année dernière','faisais'],['Les vêtements','lavés'],['Il est possible','soyons'],['Les deux garçons','revenus'],['Julie et Anne','revenues'],['Le club invite','apporter'],['La première salle','plus grande'],['Si nous avions su','posé'],['Leur petite fille','appris'],
 ['Le guide nous','description'],['La classe a demandé','autorisation'],['Il n’a répondu','réflexion'],['Clara lit','attentivement'],['Les enfants étaient','curieux'],['La température devait','précision'],['Le conseil d’administration','entreprises'],['La coopération','coopération'],['Il fallait prendre','décision'],['La lecture','lecture'],
 ['Ce carnet est','utile'],['Le projet a été présenté','clairement'],['Nous avons rencontré','jardinier'],['La participation','participation'],['Il travaille','volontiers'],['La préparation','préparation'],['Le nouvel accès','accessible'],['Les élèves ont admiré','vivacité'],['Pour mieux comprendre','explication'],['Le travail est','simplicité'],['La comparaison','comparaison'],['Le technicien','technicien'],['Nous avons choisi','sécurisé'],['Le livre est','particulièrement'],['La tranquillité','tranquillité'],['Elle écoute','soigneusement'],['L’arrosage','arrosage'],['Un groupe de','cyclistes'],['La vérification','vérification'],['Nous avons obtenu','satisfaisants'],['Ce jardin est','diversité'],['Une chercheuse','chercheuse'],['Il nous a parlé','douceur'],['La nouvelle version','immédiatement'],['L’intérêt','intérêt'],['La fiabilité','fiabilité'],
 ['Nous ferons','attention'],['Elle a [','pris'],['Il est important','tenir'],['Les participants se sont','rendu'],['Le plan a été','œuvre'],['L’équipe a [','mené'],['Il vaut','mieux'],['La recherche a','débouché'],['Elle s’est','inscrite'],['Les bénévoles ont','repéré'],['Nous avons [','pris'],['Cet exemple permet','mettre'],['Les élèves ont [','pris'],['Le groupe a [','tiré'],['Dans ce cas','de'],['La professeure a insisté','sur'],['Les visiteurs devaient','contenter'],['Il faut se','méfier'],['Les invitations seront','sous réserve de'],['La solution proposée','à'],['Nous avons renoncé','renoncé'],['Ce changement','effet'],['La discussion a','eu'],['Les jeunes ont','fait'],['L’application doit','jour'],['Le coût de cette opération','inférieur'],['Nous avons résolu','en'],['Le groupe s’est fixé','objectif'],['Les enfants ont','eu'],['Grâce à cet essai','si'],['La directrice a donné','accord'],['Les carnets sont','à la'],['Les participants ont','surmonté'],['La classe a [','constaté']
];
const exactSpecial=[
 [/participants a permis de transporter/,'coopération'],[/du texte a donné lieu/,'lecture'],[/de l’équipe au concours/,'participation'],[/de ce projet a nécessité/,'préparation'],[/des consignes\./,'simplicité'],[/des résultats apparaît/,'comparaison'],[/a expliqué comment la pièce/,'technicien'],[/de ce quartier plaît/,'tranquillité'],[/des plantes dépend/,'arrosage'],[/des objets est indispensable/,'vérification'],[/spécialisée dans les sciences/,'chercheuse'],[/des visiteurs augmente/,'intérêt'],[/des informations est primordiale/,'fiabilité'],[/à l’idée d’acheter un nouvel écran/,'renoncé']
];
test('All grammar, derivation and lexical keys checked against independent answer sheet, with 25 distinct actual target stems at every slot',()=>{
 const seen=new Set(),distinct={};
 for(const e of ['ege','oge'])for(const p of papers(e)){
  for(const t of p.filter(q=>q.topic.startsWith('Грамматика ·')||q.topic.startsWith('Лексика ·'))){
   const line=t.prompt.split('\n').find(x=>new RegExp('\\['+t.taskNumber+'(?::|\\])').test(x));
   assert.ok(line,`missing target gap ${t.taskNumber}`);
   const answer=t.options?selected(t):t.correctAnswer;
   const lookup=exactSpecial.find(([r])=>r.test(line))?.[1]??answers.find(([pre])=>line.startsWith(pre))?.[1];
   assert.ok(lookup,'Unreviewed stem: '+line);
   assert.equal(answer,lookup,line);
   seen.add(line.replace(/\[\d+(?:: ([^\]]+))?\]/g,(_m,c)=>'_____'+(c??'')));
   const slot=e+':'+t.taskNumber; (distinct[slot]??=new Set()).add(line);
  }
 }
 for(const [slot,stems] of Object.entries(distinct))assert.equal(stems.size,25,`${slot} has only ${stems.size} actual targeted stems`);
 assert.ok(seen.size>=100,'at least 100 manually reviewed distinct grammar/word-use contexts');
});

test('All written and oral samples satisfy volume, own theme, scoring and native accents',()=>{
 for(const e of ['ege','oge']){
  const is=e==='ege',ps=papers(e);
  const pictures=new Set();
  for(const p of ps){
   const email=at(p,is?37:35),model=email.solutionText.split('Пример одного подхода:\n')[1].split('\n\nКритерии')[0];
   assert.ok(words(model)>=100&&words(model)<=(is?140:120),words(model)+' words in e-mail');
   assert.match(model,/Merci pour ton message/);assert.match(model,/À bientôt/);
   if(is)assert.equal((model.match(/\?/g)??[]).length,3);
   else assert.equal((model.match(/\?/g)??[]).length,0);
   const reading=at(p,is?39:36);assert.match(reading.prompt,/Lisez à haute voix/);assert.match(reading.solutionText,/фонетических ошибок/);
   const dialogue=at(p,is?41:37);assert.equal(dialogue.audioText.match(/Question \d\./g).length,is?5:6);
   assert.equal(dialogue.audioLocale,'fr-FR');
   if(is){
    const essay=at(p,38),values=[...essay.prompt.matchAll(/^.+ — (\d+)%$/gm)].map(x=>+x[1]);
    assert.equal(values.length,10);for(const v of [values.slice(0,5),values.slice(5)])assert.equal(v.reduce((a,b)=>a+b,0),100);
    const models=essay.solutionText.split(/Возможный ответ 38\.[12]:\n/).slice(1).map(s=>s.split('\n\nКритерии')[0]);
    assert.equal(models.length,2);
    for(const [i,s] of models.entries()){
     assert.ok(words(s)>=200&&words(s)<=250,words(s)+' words in essay');
     assert.ok(s.includes((values[i*5]-values[i*5+1])+' points de pourcentage'));
     for(const v of values.slice(i*5,i*5+3))assert.ok(s.includes(v+' %'));
    }
    assert.equal((essay.illustrationSvg.match(/<path /g)??[]).length,5);
    const speech=at(p,42);assert.match(speech.prompt,/Vous préparez/);assert.match(speech.solutionText,/j’ai trouvé deux illustrations/);
    pictures.add(speech.illustrationSvg);assert.match(speech.illustrationSvg,/<svg.*<path/s);
   }else{
    const monologue=at(p,38).solutionText.split('Возможный ответ:\n')[1].split('\n\nКритерии')[0];
    const count=monologue.split(/[.!?](?=\s|$)/).filter(x=>x.trim()).length;assert.ok(count>=10&&count<=12,count+' oral phrases');
   }
  }
  if(is)assert.equal(pictures.size,25);
 }
});
test('Rejects unknown subjects and non-existent paper numbers',()=>{for(const n of [0,26,1.3,NaN])assert.throws(()=>build('ege','french',n));assert.throws(()=>build('oge','biology',1));});
