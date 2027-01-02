import type { FullExamSpec, FullExamTaskSeed } from './examFullTypes.ts';

// Authored fictional German-language scenarios; no official test question,
// soundtrack or photograph is distributed. Structural authority: FIPI 2027.
type Exam='ege'|'oge';
type Task=FullExamTaskSeed;
const official=(e:Exam)=>'https://doc.fipi.ru/'+e+'/demoversii-specifikacii-kodifikatory/2027/nya_'+(e==='ege'?'11':'9')+'_2027.zip';
export const germanExamSpecs:Record<string,FullExamSpec>={
  'ege:german':{totalTasks:42,part1Count:38,part2Start:39,durationMinutes:207,maxPrimary:82,sourceUrl:official('ege'),notes:'38 письменных заданий (190 мин) и 4 устных (17 мин отдельно). №39–42 — устные №1–4. Авторский тренажёр; озвучивание синтетическое, открытые ответы требуют экспертной проверки.'},
  'oge:german':{totalTasks:38,part1Count:35,part2Start:36,durationMinutes:135,maxPrimary:68,sourceUrl:official('oge'),notes:'35 письменных заданий (120 мин) и 3 устных (15 мин отдельно). №36–38 — устные №1–3. Авторский тренажёр; озвучивание синтетическое, открытые ответы требуют экспертной проверки.'},
};
const wrap=<T,>(xs:readonly T[],i:number):T=>xs[((i%xs.length)+xs.length)%xs.length]!;
const list=(xs:readonly string[],letters=false)=>xs.map((v,i)=>(letters?String.fromCharCode(65+i):String(i+1))+'. '+v).join('\n');
function shuffled<T>(xs:readonly T[],seed:number):T[]{
  const out=[...xs];let s=seed|0;for(let i=out.length-1;i>0;i--){s=(Math.imul(s,1664525)+1013904223)|0;const j=(s>>>0)%(i+1);[out[i],out[j]]=[out[j]!,out[i]!];}return out;
}
const short=(i:number,topic:string,prompt:string,key:string,solutionText:string,maxPoints=1):Task=>({taskNumber:i,part:1,topic,prompt,options:null,correctAnswer:key,solutionText,maxPoints});
const heard=(t:Task,audioText:string)=>({...t,audioLocale:'de-DE',audioText});
const choice=(i:number,topic:string,prompt:string,right:string,wrong:readonly string[],seed:number,why:string):Task=>{
  const variants=shuffled([right,...wrong],seed);const key=String(variants.indexOf(right)+1);
  return {...short(i,topic,prompt+'\n'+variants.map((v,k)=>(k+1)+') '+v).join('\n'),key,'Верный вариант '+key+': '+right+'\n'+why),options:variants.map((_,k)=>String(k+1))};
};
const open=(i:number,topic:string,prompt:string,solutionText:string,maxPoints:number,oral=false):Task=>({
  taskNumber:i,part:oral?2:1,topic,prompt,options:null,correctAnswer:null,solutionText,maxPoints,
  manualReason:oral?'Устный ответ оценивается по содержанию и качеству речи; распознавание текста не измеряет фонетику.':'Открытый письменный ответ: нужны содержательная и языковая проверка.',
});
type Report=[title:string,place:string,problem:string,action:string,obstacle:string,adjustment:string,result:string,lesson:string,headline:string];
const reports:Report[]=[
 ['Unser Büchertausch','in der Bahnhofshalle','Viele Pendler hatten gelesene Bücher zu Hause, am Bahnhof aber nichts zum Lesen.','Eine Jugendgruppe stellte ein Tauschregal neben den Fahrkartenautomaten.','Bei einem Regenschauer wurden die Bücher von nassen Jacken beschädigt.','Das Regal erhielt eine durchsichtige Abdeckung.','Seitdem geben Reisende auch an verregneten Tagen ihre Bücher ab.','Ein Angebot muss zum Alltag der Menschen passen.','Lesestoff auf dem Weg zur Arbeit'],
 ['Der Garten ohne Gießkanne','auf einem Schulhof','In den Sommerferien vertrockneten die Kräuter im Schulgarten.','Die Garten-AG baute eine Anlage, die Wasser aus einer Regentonne in den Boden leitete.','Nach zwei heißen Wochen war die Tonne leer.','Die Gruppe legte Stroh um die Pflanzen und verringerte so die Verdunstung.','Im August überlebte auch der empfindliche Salat.','Wassersparen beginnt beim Boden.','Feuchtigkeit im Schulbeet bewahren'],
 ['Die stille Stadtführung','in einem Stadtteil','Bei bisherigen Führungen hörten Besucher die Erklärungen neben der Hauptstraße kaum.','Ein Verein entwickelte eine Route durch ruhigere Hinterhöfe.','Ein Hof war wegen Bauarbeiten plötzlich geschlossen.','Die Stadtführer legten einen zweiten, barrierearmen Weg fest.','Nun können auch Menschen mit Hörgeräten der Führung besser folgen.','Eine gute Route berücksichtigt die Bedürfnisse unterschiedlicher Gäste.','Geschichte abseits vom Verkehrslärm'],
 ['Eine Werkstatt für alte Räder','in einem Jugendzentrum','Kinder wuchsen aus Fahrrädern heraus, obwohl diese noch sicher waren.','Mechaniker zeigten Jugendlichen, wie man die Räder prüft und repariert.','Eine ungewöhnliche Bremse ließ sich mit den vorhandenen Teilen nicht reparieren.','Die Werkstatt legte ein Verzeichnis passender Ersatzteile an.','Mehrere überholte Räder konnten an neue Fahrer weitergegeben werden.','Reparieren setzt Wissen über die Sicherheit voraus.','Weiterfahren statt wegwerfen'],
 ['Kino unter freiem Himmel','auf dem Marktplatz','Das kleine Kino war für große Schulklassen zu eng.','Die Schüler organisierten eine Filmvorführung am Abend auf dem Platz.','Bei der ersten Probe blendete die Straßenbeleuchtung die Leinwand.','Der Hausmeister stellte die Leinwand auf die andere Seite des Platzes.','Auch aus den hinteren Reihen war das Bild gut zu erkennen.','Vor einem öffentlichen Termin lohnt sich eine Probe am richtigen Ort.','Wenn der Marktplatz zum Kinosaal wird'],
 ['Spuren im Schnee','am Waldrand','Kinder konnten im Winter kaum unterscheiden, welche Tiere nachts unterwegs waren.','Eine Försterin zeigte ihnen, wie man Abdrücke im Schnee vergleicht.','Nach einem Tauwetter waren die Umrisse kaum noch zu erkennen.','Die Gruppe hielt Größe und Abstand der Spuren gleich bei der Entdeckung fest.','Später konnte sie Hasenspuren von denen eines Fuchses unterscheiden.','Beobachtungen werden erst durch sorgfältige Aufzeichnungen vergleichbar.','Tiere erkennen, ohne sie zu stören'],
 ['Der Schulkiosk ohne Einwegbecher','in einer Schulkantine','Nach der Pause lagen überall leere Pappbecher.','Die Klasse erprobte Mehrwegbecher mit einem kleinen Pfand.','Am ersten Tag brachten viele Schüler ihre Becher nicht zurück.','Ein gut sichtbarer Rückgabekorb wurde direkt am Ausgang aufgestellt.','Die Zahl der benutzten Einwegbecher ging deutlich zurück.','Umweltfreundliches Verhalten muss praktisch sein.','Eine bessere Rückgabe spart Abfall'],
 ['Licht für die Bühne','im Schultheater','Die Gesichter der Schauspieler blieben auf Aufnahmen zu dunkel.','Ein Technikteam verteilte kleine Lampen entlang der Bühne.','Dabei entstand hinter den Darstellern ein störender Schatten.','Die Lampen wurden seitlich und in unterschiedlicher Höhe befestigt.','Die Mimik der Schauspieler war auch auf den hinteren Plätzen sichtbar.','Nicht die Menge, sondern die Richtung des Lichts ist entscheidend.','Die richtige Beleuchtung eines Auftritts'],
 ['Eine Karte zum Anfassen','in einem Museum','Die übliche Übersichtskarte war für blinde Gäste kaum nutzbar.','Das Museum erstellte eine tastbare Karte mit erhabenen Linien.','Die ersten Linien lagen zu dicht nebeneinander.','Besucher testeten eine vergrößerte Version mit klareren Symbolen.','Sie fanden den Ausgang nun ohne fremde Hilfe.','Barrierefreiheit lässt sich nur gemeinsam mit Nutzern sinnvoll erproben.','Orientierung mit den Fingern'],
 ['Der Frühstücksklub','in einer Nachbarschaftsküche','Einige Jugendliche kamen ohne Frühstück zur Schule.','Ehrenamtliche bereiteten vor Unterrichtsbeginn einfache Mahlzeiten zu.','Die zuerst gewählte Uhrzeit war für Kinder aus einem entfernten Ort zu früh.','Auch nach Ankunft des letzten Busses blieb die Küche geöffnet.','Mehr Jugendliche konnten in Ruhe essen.','Ein Zeitplan sollte zu den tatsächlichen Wegen der Teilnehmer passen.','Morgens gemeinsam essen'],
 ['Ein Archiv von Familienrezepten','in einer Stadtbibliothek','Alte handgeschriebene Rezepte gingen beim Umzug vieler Familien verloren.','Eine Bibliothekarin scannte die Rezepte mit Zustimmung der Besitzer.','Bei einem Rezept fehlte ein wichtiges Maß.','Die Köchin erklärte die richtige Konsistenz des Teigs.','Jüngere Familienmitglieder konnten das Gericht erstmals selbst zubereiten.','Ein Rezept vermittelt manchmal auch Erfahrung, nicht nur Mengen.','Geschmackserinnerungen erhalten'],
 ['Fahrradwege im Winter','auf dem Weg zur Schule','Einige Radwege waren morgens noch vereist.','Freiwillige kartierten gefährliche Stellen nach dem ersten Frost.','Ein Abschnitt taute mittags auf und fror am Abend erneut.','Die Karte bekam deshalb Uhrzeiten und ein Datum.','Radfahrer konnten aktuelle Hinweise von veralteten unterscheiden.','Eine Ortsangabe allein reicht bei wechselndem Wetter nicht aus.','Sicher unterwegs bei Frost'],
 ['Koffer für die Experimentier-AG','in einer Grundschule','Mehrere Klassen wollten Experimente machen, besaßen aber kaum Geräte.','Die älteren Schüler packten mobile Sets mit einfachen Messinstrumenten.','Mit einem Messbecher ohne Skala konnten Kinder Ergebnisse schlecht vergleichen.','Der Gruppe wurden deutlich beschriftete Becher beigelegt.','Die Kinder dokumentierten anschließend ihre Versuchsergebnisse genauer.','Messgeräte brauchen verständliche Angaben.','Wissenschaft zum Ausleihen'],
 ['Die Pflanzentauschbörse','auf einem Gemeinschaftsplatz','Anwohner kauften viele Pflanzen, die in ihrem Garten nicht gedeihen konnten.','Die Nachbarschaft organisierte eine Börse für Ableger und Samen.','Zunächst stand auf vielen Töpfen nur der Pflanzenname.','Die Gärtner ergänzten Hinweise zu Licht und Wasserbedarf.','Die getauschten Pflanzen fanden häufiger einen passenden Standort.','Beim Weitergeben zählt auch das Wissen über die Pflege.','Die passenden Pflanzen für jeden Garten'],
 ['Ein Abend voller Sterne','auf einem Hügel am Stadtrand','Jugendliche hatten noch nie einen dunklen Sternenhimmel gesehen.','Eine Astronomiegruppe lud sie zu einem Beobachtungsabend ein.','Viele blendeten einander mit weißen Handylampen.','Die Betreuer erklärten die Wirkung schwachen roten Lichts.','Nach einiger Zeit konnten die Teilnehmer deutlich mehr Sterne sehen.','Das Auge braucht Zeit, um sich an Dunkelheit anzupassen.','Mit wenig Licht mehr Sterne sehen'],
 ['Spielplatz der Generationen','in einem Wohnviertel','Ältere Bewohner und junge Familien nutzten den Park zu verschiedenen Zeiten.','Ein Verein stellte Spieltische mit einfachen Brettspielen auf.','Auf den neuen Bänken saßen ältere Gäste in der Mittagssonne zu heiß.','Ein Sonnensegel wurde über die Tische gespannt.','Dort spielten nun Kinder und Senioren regelmäßig zusammen.','Bequeme gemeinsame Orte erleichtern Begegnungen.','Vom Nebeneinander zum Miteinander'],
 ['Der Chor probt anders','im Musikraum','Einige Sänger konnten komplizierte Einsätze in den Proben schlecht finden.','Die Chorleiterin nahm einzelne Stimmgruppen getrennt auf.','Über kleine Telefonlautsprecher gingen die tiefen Töne unter.','Die Dateien wurden auch mit einer gut sichtbaren Notenzeile angeboten.','Die Sänger fanden beim gemeinsamen Singen ihre Einsätze sicherer.','Übungsmaterial sollte verschiedene Zugänge bieten.','Sich im mehrstimmigen Gesang orientieren'],
 ['Die Schulzeitung liest genau','in einer Redaktion','Im Schülerchat wurden unbestätigte Geschichten als Nachrichten weitergegeben.','Die Redaktion führte für wichtige Angaben eine zweite unabhängige Quelle ein.','Bei einer Veranstaltung widersprachen sich zwei Berichte.','Die Schüler fragten bei der verantwortlichen Person nach und kennzeichneten Unsicherheit.','Sie veröffentlichten eine korrigierte Meldung statt einer schnellen Vermutung.','Sorgfältige Recherche ist wichtiger als Geschwindigkeit.','Eine Nachricht erst prüfen'],
 ['Markt der Sprachen','in einer Volkshochschule','Neu zugezogene Familien fanden schwer Gesprächspartner zum Deutschüben.','Lernende bauten kleine Stationen für Gespräche aus dem Alltag auf.','Bei einer Station sprachen Fortgeschrittene so schnell, dass Anfänger verstummten.','Die Moderatoren vereinbarten kurze Redezeiten und Rückfragen.','Auch Anfänger beteiligten sich häufiger an Gesprächen.','Alle brauchen Zeit und einen verständlichen Gesprächseinstieg.','Miteinander sprechen lernen'],
 ['Ein Messnetz für die Hitze','in einem Stadtpark','Temperaturen wurden bisher nur an einer einzigen Stelle gemessen.','Schüler verglichen Messwerte von einer Wiese und verschiedenen Wegen.','Ein Gerät hing versehentlich den ganzen Vormittag in direkter Sonne.','Die Gruppe nutzte danach identische geschützte Messstellen.','Die Daten zeigten deutlicher, wo der Schatten für Besucher fehlte.','Nur unter vergleichbaren Bedingungen liefern Messungen nützliche Unterschiede.','Kühle Plätze anhand von Messungen finden'],
 ['Der mobile Bücherkoffer','in einem Seniorenheim','Manche Bewohner konnten den Weg zur Bibliothek nicht mehr zu Fuß schaffen.','Freiwillige verteilten jede Woche Bücher mit einem Rollkoffer.','Sehr dicke Bände machten ihn unhandlich.','Eine Liste ermöglichte gezielte Bestellungen statt einer riesigen Auswahl.','Die Helfer transportierten weniger Gewicht und erfüllten mehr Wünsche.','Vorbereitete Auswahl kann ein Angebot zugänglicher machen.','Bücher direkt zu den Lesern bringen'],
 ['Kleidung für die Theater-AG','in einer alten Turnhalle','Für verschiedene Stücke brauchten Schüler ständig neue Kostüme.','Zwei Schulen katalogisierten ihre vorhandene Theaterkleidung.','Auf manchen Bildern ließen sich ähnliche Stoffe nicht unterscheiden.','Die Schüler ergänzten Maße und Angaben zum Material.','Die Kostüme konnten nun ohne lange Anprobe ausgewählt werden.','Ein gutes Verzeichnis nennt die für die Entscheidung wichtigen Merkmale.','Kostüme gemeinsam nutzen'],
 ['Klangbilder vom Fluss','an einem Flussufer','Viele Spaziergänger achteten kaum auf die Geräusche der Natur.','Eine Biologiegruppe nahm an mehreren Stellen kurze Vogelstimmen auf.','Die Aufnahme unter einer Brücke enthielt vor allem Verkehrslärm.','Die Jugendlichen wählten morgens einen leiseren Standort.','Die Unterschiede der Vogelstimmen waren gut zu hören.','Die Umgebung beeinflusst, was eine Aufnahme tatsächlich zeigt.','Den Fluss mit den Ohren entdecken'],
 ['Eine Schaufensterausstellung','in einer Einkaufsstraße','Viele Passanten kannten die Geschichte alter Gebäude nicht.','Eine Klasse stellte alte und neue Straßenansichten in Schaufenstern gegenüber.','Zwei Fotos zeigten dasselbe Geschäft scheinbar an verschiedenen Orten.','In alten Adressbüchern fanden die Schüler einen früheren Umzug.','Die Ausstellung erklärte anschließend auch Veränderungen der Straße.','Historische Bilder brauchen Informationen über Zeit und Ort.','Die Vergangenheit einer Straße sichtbar machen'],
 ['Sicher kochen lernen','in einer Lehrküche','Junge Köche hatten Mühe, die unterschiedlichen Arbeitsgänge gleichzeitig zu planen.','Eine Ausbilderin zeichnete einen Ablaufplan mit Symbolen an die Wand.','Die angegebenen Minuten passten nicht zu den unterschiedlichen Herden.','Der Plan ergänzte Hinweise auf sichtbare Merkmale wie kochendes Wasser.','Die Schüler arbeiteten selbstständiger und konnten besser auf Abweichungen reagieren.','Ein Plan braucht neben Zeitangaben auch überprüfbare Merkmale.','Küchenarbeit Schritt für Schritt organisieren'],
];
const paraphrases:[problem:string,obstacle:string,result:string,question:string][]=[
 ['Auf der Fahrt fehlte oft Lesestoff, während zu Hause alte Bücher lagen.','Bei schlechtem Wetter litten die ersten Bücher unter der Feuchtigkeit.','Der Tausch funktionierte schließlich auch bei Regen.','Wie ließ sich das Tauschregal gegen Feuchtigkeit schützen?'],
 ['Während der schulfreien Zeit bekamen empfindliche Pflanzen zu wenig Wasser.','Eine längere Hitzeperiode erschöpfte den Wasservorrat.','Das Gemüse hielt die Ferien nach der Änderung besser durch.','Was half, die Feuchtigkeit länger im Beet zu halten?'],
 ['Der Straßenlärm beeinträchtigte das Verstehen der Erklärungen.','Eine Baustelle unterbrach die gewählte Strecke.','Auch Besucher mit eingeschränktem Hörvermögen konnten besser zuhören.','Weshalb verlegte der Verein die Stadtführung in Hinterhöfe?'],
 ['Es gab gebrauchte, noch brauchbare Räder ohne passende junge Fahrer.','Für ein bestimmtes Bremsenmodell fehlte das Material.','Die reparierten Fahrräder hatten anschließend wieder Nutzer.','Warum lohnt es sich, die technische Sicherheit gebrauchter Räder zu prüfen?'],
 ['Der Innenraum des Kinos bot nicht genügend Sitzplätze für Schulklassen.','Eine Lampe aus der Umgebung störte die Sicht auf das Bild.','Das Publikum konnte schließlich auch aus größerer Entfernung gut sehen.','Wieso musste der Standort der Leinwand verändert werden?'],
 ['Die jungen Beobachter konnten die nächtlichen Besucher des Waldes schwer bestimmen.','Als es wärmer wurde, verschwanden wichtige Merkmale der Abdrücke.','Die Kinder erkannten die Unterschiede zwischen Fuchs und Hase anhand ihrer Notizen.','Wie konnten die Kinder unterschiedliche Abdrücke bestimmen?'],
 ['In den Schulpausen entstand viel Abfall aus Getränkebehältern.','Viele Gefäße aus dem ersten Versuch blieben bei den Benutzern.','Schließlich brauchte man erheblich weniger Becher zum Wegwerfen.','Wie wurde die Rückgabe von Mehrwegbechern vereinfacht?'],
 ['Auf der Bühne waren die Gesichtszüge im Bild nicht deutlich sichtbar.','Eine ungeschickt aufgestellte Lichtquelle warf einen unerwünschten Schatten.','Die Zuschauer konnten schließlich auch von hinten die Gesichter gut sehen.','Warum war die Position der Lampen auf der Bühne wichtig?'],
 ['Menschen ohne Sehvermögen hatten Schwierigkeiten mit dem bisherigen Informationsmaterial.','Bei der ersten Karte ließen sich nahe Linien nicht gut unterscheiden.','Mit der überarbeiteten Karte war ein selbstständiger Weg zum Ausgang möglich.','Wie wurde der Museumsplan für blinde Besucher verbessert?'],
 ['Manche Schüler hatten vor dem Unterricht noch nichts gegessen.','Das erste Zeitfenster schloss Kinder mit einem längeren Schulweg aus.','Auch später eintreffende Schüler konnten nun am Frühstück teilnehmen.','Warum passte die Küche ihre Öffnungszeiten an?'],
 ['Private Kochanleitungen drohten bei Veränderungen in den Haushalten verloren zu gehen.','Bei einer Speise war nicht mehr bekannt, wie viel von einer Zutat nötig war.','Ein Gericht konnte von der nächsten Generation erfolgreich nachgekocht werden.','Warum genügte es bei manchen Rezepten nicht, den Text zu kopieren?'],
 ['Bei tiefen Temperaturen entstanden gefährliche glatte Stellen auf Schulwegen.','Ein scheinbar sicherer Weg konnte innerhalb eines Tages wieder glatt werden.','Die Hinweise ließen sich nach ihrer Aktualität beurteilen.','Weshalb enthielt die Radwegekarte später nicht nur Orte, sondern auch Zeiten?'],
 ['Für den naturwissenschaftlichen Unterricht fehlten mehreren Gruppen geeignete Geräte.','Ein unbeschriftetes Messgefäß erschwerte die quantitative Auswertung.','Mit geeigneten Geräten erfassten die Kinder ihre Ergebnisse genauer.','Welche Rolle spielten Skalen bei den Schulversuchen?'],
 ['Einige gekaufte Pflanzen passten nicht zu den Bedingungen am jeweiligen Standort.','Wichtige Informationen zur Pflege fehlten auf den ersten Pflanzengefäßen.','Die neuen Besitzer fanden öfter geeignete Plätze für ihre Pflanzen.','Was musste außer dem Namen einer Pflanze angegeben werden?'],
 ['Vielen Teilnehmern fehlte Erfahrung mit nächtlichen Himmelsbeobachtungen.','Helles weißes Licht aus den Mobiltelefonen behinderte andere Beobachter.','Nach einer Ruhephase im schwächeren Licht waren mehr Himmelskörper sichtbar.','Warum wurden schwache rote Lampen empfohlen?'],
 ['Unterschiedliche Altersgruppen begegneten einander bei der Parknutzung selten.','Die Sitzgelegenheiten waren zu einer bestimmten Tageszeit unangenehm heiß.','Ein gemeinsames Freizeitangebot wurde generationenübergreifend genutzt.','Wie wurden die Spielplätze für Jung und Alt angenehmer?'],
 ['Schwierige Stellen der Musik waren während gemeinsamer Proben nicht leicht zu finden.','Tiefe Stimmen waren über bestimmte Lautsprecher schwer zu hören.','Die Mitglieder fanden im Chor den richtigen Zeitpunkt zum Singen besser.','Welche zusätzliche Hilfe erleichterte den Sängern die Orientierung?'],
 ['Ungeprüfte Behauptungen wurden im Chat mit gesicherten Nachrichten verwechselt.','Zu einem Ereignis gab es zwei voneinander abweichende Berichte.','Die Redaktion entschied sich für eine überprüfte Berichtigung statt für eine Vermutung.','Wie ging die Schülerzeitung mit widersprüchlichen Meldungen um?'],
 ['Neu zugewanderten Menschen fehlten Möglichkeiten zu alltäglichen Gesprächen.','Schnelles Sprechen einiger Teilnehmer erschwerte den Einstieg für andere.','Menschen mit wenig Sprachpraxis beteiligten sich öfter.','Welche Regeln halfen den Anfängern bei Gesprächen?'],
 ['Ein einziger Messort konnte die Temperaturunterschiede im ganzen Park nicht zeigen.','Eines der Instrumente war nicht vor direkter Sonnenstrahlung geschützt.','Die Vergleichsdaten halfen, Orte mit fehlendem Schatten zu erkennen.','Weshalb änderte die Gruppe die Bedingungen ihrer Temperaturmessungen?'],
 ['Der Bibliotheksbesuch war für manche ältere Menschen körperlich schwierig.','Schwere Bücher machten den ersten Transport unnötig anstrengend.','Die Helfer konnten mit leichterem Gepäck mehr individuelle Wünsche erfüllen.','Wie verringerte eine Bestellliste das Gewicht beim Bücherdienst?'],
 ['Für neue Theaterstücke wurden oft zusätzliche Kleidungsstücke benötigt.','Auf Fotos waren gewisse Materialien nicht eindeutig erkennbar.','Mit dem erweiterten Verzeichnis ließen sich geeignete Kostüme gezielter auswählen.','Welche Angaben wurden zum gemeinsamen Kostümverzeichnis hinzugefügt?'],
 ['Bei Spaziergängen wurden Umgebungsgeräusche oft wenig beachtet.','In einer Tonaufnahme überlagerte Verkehr die Naturgeräusche.','Mit einem günstigeren Aufnahmeort wurden verschiedene Vogelstimmen unterscheidbar.','Warum änderten die Jugendlichen den Ort ihrer Tonaufnahmen?'],
 ['Vorbeigehende Menschen wussten wenig über die Vergangenheit der Gebäude.','Die Ortsangaben zweier Bilder wirkten zunächst unvereinbar.','Die Ausstellung behandelte außer dem Geschäft auch die Entwicklung der Straße.','Welche Quelle klärte den scheinbaren Widerspruch der Straßenfotos?'],
 ['Unerfahrene Köche konnten mehrere Arbeitsschritte zeitlich schwer aufeinander abstimmen.','Verschiedene Herde machten starre Zeitvorgaben unzuverlässig.','Mit beobachtbaren Kriterien reagierten die Lernenden besser auf Veränderungen.','Warum reichten Minutenangaben im Küchenplan nicht aus?'],
];
const names=['Lea','Jonas','Mira','Felix','Nora','Emil','Amira','Lukas','Tessa','Leon','Elif','Paul','Maja','Aron','Sofia','Ben','Lina','David','Jana','Tom','Hanna','Noah','Ida','Samir','Clara'];
const records=(n:number,count:number)=>Array.from({length:count},(_,i)=>wrap(reports,n+i));
const matching=(i:number,topic:string,lead:string,items:string[],keys:string[],extra:string,n:number,points:number,audio=false)=>{
  const choices=shuffled([...keys,extra],n*127+i),answer=keys.map(v=>choices.indexOf(v)+1).join('');
  const t={...short(i,topic,lead+'\n\n'+(audio?'':list(items,true)+'\n\n')+list(choices)+'\nОтвет: цифры по порядку A, B, … без пробелов.',answer,
    keys.map((v,j)=>String.fromCharCode(65+j)+' → '+(choices.indexOf(v)+1)+': '+v).join('\n'),points),scoring:'positional' as const};
  return audio?heard(t,items.map((v,j)=>'Person '+String.fromCharCode(65+j)+'. '+v).join('\n\n')):t;
};
function interview(r:Report,who:string){
 const [title,place,problem,action,obstacle,adjust,result,lesson]=r;
 return 'Moderatorin: Willkommen zu unserer Sendung über junge Menschen, die ihre Umgebung mit kleinen Projekten verändern. Heute sprechen wir mit '+who+' über „'+title+'“. Wie kam es zu der Idee?\n'+
 'Gast: Die Idee entstand '+place+'. '+problem+' Es gab damals noch keinen festen Plan. Deshalb haben wir zunächst Menschen gefragt, die die Situation aus eigener Erfahrung kannten. Erst danach entschieden wir uns für einen kleinen Versuch.\n'+
 'Moderatorin: Was haben Sie dann tatsächlich gemacht?\nGast: '+action+' Wir wollten nicht sofort viel Geld ausgeben. Wenn sich der Versuch als ungeeignet erwiesen hätte, hätten wir ihn mit wenig Aufwand verändern können.\n'+
 'Moderatorin: Gab es dabei auch Schwierigkeiten?\nGast: '+obstacle+' Gerade weil wir in der Vorbereitung so lange diskutiert hatten, hat uns das sehr überrascht. Wir haben die Schwierigkeit nicht verschwiegen, sondern den Nutzern gezeigt und sie nach ihren Vorschlägen gefragt.\n'+
 'Moderatorin: Wie reagierte das Team konkret darauf?\nGast: '+adjust+' Wir haben unsere Beobachtungen vor und nach der Veränderung miteinander verglichen. Dazu genügte keine Liste mit den Stunden, die wir gearbeitet hatten.\n'+
 'Moderatorin: Woran haben Sie den Nutzen schließlich erkannt?\nGast: '+result+' Das war für mich überzeugender als jede Zahl über die Anzahl unserer Treffen. Ich würde nicht behaupten, damit alle Probleme gelöst zu haben.\n'+
 'Moderatorin: Welche Schlussfolgerung ziehen Sie daraus?\nGast: '+lesson+' Wer ein ähnliches Vorhaben plant, sollte zunächst die Situation am eigenen Ort untersuchen, statt einfach unseren ersten Plan zu kopieren.';
}
function reportText(r:Report,who:string){
 const [title,place,problem,action,obstacle,adjust,result,lesson]=r;
 return 'Als ich '+place+' das Projekt „'+title+'“ besuchte, nahm sich '+who+' Zeit, mir die Unterlagen der Gruppe zu zeigen. Auf der ersten Seite stand nicht etwa ein Wunsch nach neuen Geräten, sondern eine Beobachtung aus dem gewöhnlichen Alltag. '+problem+' Die Verantwortlichen hatten zunächst nur eine ungenaue Vermutung darüber, was sich ändern sollte. Sie fragten deshalb Menschen mit eigener Erfahrung.\n\n'+
 'Aus diesen Gesprächen entstand ein bewusst kleiner Versuch. '+action+' Ein Teil der Gruppe hätte lieber sofort eine endgültige Lösung umgesetzt. Doch solange noch niemand wusste, ob die Idee von den Betroffenen angenommen werden würde, wollte das Team keine großen Summen einsetzen. Das bedeutete nicht, dass die Gruppe keine langfristigen Ziele hatte. Sie wollte zunächst geeignete Entscheidungen treffen können.\n\n'+
 'Bei der Erprobung zeigte sich, dass auch ein gut gemeinter Plan Lücken haben kann. '+obstacle+' Für die Mitglieder war das kein Grund, den Versuch abzubrechen. Sie suchten vielmehr nach einer überprüfbaren Veränderung und fragten die Betroffenen, was im Alltag tatsächlich half. '+adjust+'\n\n'+
 'Auf der letzten Seite des Berichts stand diese Beobachtung: '+result+' Die Gruppe war mit dem Ergebnis zufrieden, auch wenn sie nicht alle Schwierigkeiten beseitigen konnte. '+who+' erklärte mir, dass eine genaue Aufstellung der Arbeitsstunden allein noch keinen Nutzen belege. Der Bericht endete mit einem Satz, der mir im Gedächtnis geblieben ist: „'+lesson+'“ Eine Gruppe aus einer anderen Gegend sollte den ursprünglichen Plan also nicht blind übernehmen, sondern dort eigene Erfahrungen sammeln.';
}
function statements(r:Report,n:number){
 const f=paraphrases[reports.indexOf(r)]!;
 const rows:[string,number,string][]=[
   [f[0],1,'Это исходная проблема; она названа в тексте.'],
   [f[1],1,'Именно эта трудность обнаружилась при испытании.'],
   ['Die Gruppe plante von Anfang an eine teure endgültige Lösung.',2,'Сначала был выбран небольшой пробный вариант.'],
   ['Nach der ersten Schwierigkeit gab die Gruppe den Versuch vollständig auf.',2,'Команда внесла конкретное изменение: '+r[5]],
   [f[2],1,'Это результат, прямо названный в материале.'],
   ['Alle Beteiligten kannten einander schon aus der Grundschule.',3,'Нет сведений о знакомстве со школьных лет.'],
   ['Die Gemeinde bezahlte sämtliche Fahrtkosten der Gruppe.',3,'Источник финансирования поездок не упомянут.'],
   ['Die Anzahl der Treffen galt der Gruppe als einziger Beleg für den Nutzen.',2,'Польза оценивалась по изменению, а не только по количеству встреч.'],
   ['Das Projekt wurde von einer Journalistin aus dem Ausland besucht.',3,'Нет сведений о таком посещении.'],
 ];
 return shuffled(rows,n).slice(0,7);
}
function tfTask(i:number,topic:string,prefix:string,r:Report,n:number,pts:number,audioText:string):Task{
 const rows=statements(r,n);
 return heard({...short(i,topic,prefix+'\n'+list(rows.map(v=>v[0]),true),rows.map(v=>v[1]).join(''),rows.map((v,k)=>String.fromCharCode(65+k)+': '+v[1]+'. '+v[2]).join('\n'),pts),scoring:'positional'},audioText);
}
function reportQuestions(r:Report){
 const [, ,problem,action,obstacle,adjust,result,lesson]=r;
 const f=paraphrases[reports.indexOf(r)]!;
 return [
   ['Was führte ursprünglich zu dem Vorhaben?',f[0],[obstacle,result,'Die Gruppe musste eine fertige Anlage ins Ausland verkaufen.'],'Первоначальная причина предшествует пробе.'],
   ['Welche Maßnahme wurde zuerst ausprobiert?',action,[adjust,result,'Die Gruppe verlegte die Arbeit vollständig in eine andere Stadt.'],'Нужно отличить первую меру от последующей корректировки и результата.'],
   ['Warum wollte die Gruppe zunächst keine endgültige Lösung bezahlen?','Sie wollte prüfen, ob ihre Idee im Alltag nützlich sein würde.',['Die Mitglieder durften grundsätzlich kein Geld ausgeben.','Sie kannten bereits alle möglichen Schwierigkeiten.','Sie verfolgten kein langfristiges Ziel.'],'Решение отложили до получения опыта, а не из-за запрета.'],
   ['Welche Schwierigkeit trat während des ersten Versuchs auf?',f[1],[problem,action,'Sämtliche Teilnehmer mussten das Projekt sofort verlassen.'],'Это конкретное непредвиденное препятствие.'],
   ['Wie ging die Gruppe mit der Schwierigkeit um?',adjust,[action,result,'Sie beschloss, keine weiteren Rückmeldungen anzunehmen.'],'После проблемы последовала эта корректировка.'],
   ['Woran erkannten die Beteiligten den praktischen Nutzen?',f[2],[obstacle,adjust,'Sie hatten mehr Sitzungen als jede andere Gruppe organisiert.'],'Польза подтверждалась наблюдаемым эффектом.'],
   ['Welche Folgerung passt am besten zu den Erfahrungen?',lesson,['Wer ein Treffen organisiert, hat damit den Erfolg bereits bewiesen.','Eine unveränderte Lösung passt immer an jedem Ort.','Die erste Vermutung ist zuverlässiger als spätere Beobachtungen.'],'Вывод обобщает опыт, а не только повторяет последовательность событий.'],
 ] as const;
}
function egeListening(n:number):Task[]{
 const fs=records(n,7);
 const first=matching(1,'Аудирование · основная мысль','Прослушайте шесть высказываний A–F. Подберите основную мысль; одно из семи утверждений лишнее.',fs.slice(0,6).map(r=>'Ich möchte kurz von einer Initiative berichten. '+r[2]+' '+r[3]+' '+r[6]),fs.slice(0,6).map(r=>r[8]),fs[6]![8],n,2,true);
 const f=wrap(reports,n+7),audio2=interview(f,wrap(names,n+2));
 const second=tfTask(2,'Аудирование · верно, неверно, не сказано','Прослушайте разговор. Для A–G выберите 1 (Richtig), 2 (Falsch), 3 (Steht nicht im Text). Запишите семь цифр без пробелов.',f,n*29,3,audio2);
 const g=wrap(reports,n+8),audio=interview(g,wrap(names,n+8));
 const rest=reportQuestions(g).map(([q,right,wrong,why],i)=>heard(choice(3+i,'Аудирование · интервью','Общая аудиозапись №3–9. '+q,right,wrong.slice(0,2),n*101+i,why),audio));
 return [first,second,...rest];
}
function egeReading(n:number):Task[]{
 const fs=records(n+10,8);
 const first=matching(10,'Чтение · заголовки','Сопоставьте семь текстов A–G с заголовками; один заголовок лишний.',fs.slice(0,7).map(r=>[r[2],r[3],r[4],r[5],r[6]].join(' ')),fs.slice(0,7).map(r=>r[8]),fs[7]![8],n+13,3);
 const f=wrap(reports,n+18);
 // Six linked, topic-specific continuations from a single report. The opening
 // halves and remaining fragments are stored without revealing correct answers.
 const source=[f[2],f[3],f[4],f[5],f[6],f[7]];
 const halves=source.map(line=>{const words=line.replace(/[.!?]$/,'').split(' '),j=Math.max(2,Math.floor(words.length*.47));return [words.slice(0,j).join(' '),words.slice(j).join(' ')];});
 const insert=halves.map(v=>v[1]!);
 const distractors=[
  'aus dem Urlaub eine Sammlung seltener Muscheln mitgebracht hatte','zu der Aufführung einen schwarzen Anzug tragen sollte','in einem Brief die neue Telefonnummer angeben musste','mit einem Lineal die Länge des Umschlags ermittelte','vor der Prüfung alle unregelmäßigen Verben wiederholen wollte',
  'unter dem Fenster einen alten Schrank stehen ließ','bei einer Zugfahrt ihr Gepäck aufgeben konnte','im nächsten Monat an einer Ausstellung über Vulkanismus teilnehmen wollte','die Sänger auf eine Reise nach Island vorbereitete','das Gewicht einer Mineralprobe genau berechnet hatte',
  'von dem neuen Schwimmbecken im Hotel überrascht war','für den Text ein Wörterbuch aus dem Regal nahm','den Koffer mit gesammelten Briefmarken verschließen musste','eine Nachricht über das gestrige Tennismatch schrieb','die Geschichte des Bergwerks in einem Buch nachlas',
  'nach dem Konzert eine Geige stimmen wollte','eine Rechnung für das Hotelzimmer mitbringen sollte','ihre Pläne zur Besichtigung des Schlosses verschob','die Farbe der Haustür in einem Formular angekreuzt hatte','zwei Fahrkarten zum Flughafen kaufen wollte',
  'vor dem Essen die Taschenlampe ins Auto legte','das Schiffsmodell in einer Vitrine befestigte','einen Brief über eine Kreuzfahrt geschrieben hatte','das Datum der nächsten Mathestunde erfahren wollte','auf die Bestellung eines winterfesten Schlafsacks verzichtete',
 ];
 const alternatives=shuffled([...insert,wrap(distractors,n)],n*951+11);
 const passage='Das Projekt „'+f[0]+'“ fand '+f[1]+' statt.\n'+halves.map(([head],i)=>head+' ['+String.fromCharCode(65+i)+'].').join(' ');
 const second={...short(11,'Чтение · восстановление текста','Восстановите шесть фрагментов A–F связного рассказа. Один фрагмент лишний.\n\n'+passage+'\n\n'+list(alternatives)+'\nВведите шесть цифр без пробелов.',insert.map(v=>alternatives.indexOf(v)+1).join(''),source.join('\n'),2),scoring:'positional' as const};
 const g=wrap(reports,n+19),text=reportText(g,wrap(names,n+4));
 return [first,second,...reportQuestions(g).map(([q,right,wrong,why],i)=>choice(12+i,'Чтение · полное понимание','Общий текст №12–18:\n\n'+text+'\n\n'+q,right,wrong,n*873+i,why))];
}

type Appointment=[activity:string,oldDay:string,day:string,forgot:string,objA:string,objB:string,oldPlace:string,place:string,otherPlace:string,why:string,whyA:string,whyB:string];
const appointments:Appointment[]=[
 ['den Besuch im Planetarium','Montag','Dienstag','mein Notizbuch','meine Mütze','meinen Schal','am Haupteingang','vor dem Museum','am Bahnhof','Die Straßenbahn fährt heute nicht.','Der Eintritt ist teurer geworden.','Der Vortrag ist abgesagt.'],
 ['die Chorprobe','Donnerstag','Freitag','meine Notenmappe','meine Trinkflasche','meinen Stift','im Musikraum','in der Aula','auf dem Hof','Die Heizung im Musikraum ist kaputt.','Zu wenige Leute haben zugesagt.','Wegen des Konzerts ist die Aula geschlossen.'],
 ['den Besuch in der Töpferwerkstatt','Samstag','Sonntag','meine Schürze','meine Handschuhe','meine Brille','an der Bushaltestelle','vor der Werkstatt','im Café','Die Glasur muss noch trocknen.','Die Lehrerin ist krank.','Die Werkstatt hat keine Stühle.'],
 ['das Fußballturnier','Mittwoch','Samstag','meine Sportschuhe','meinen Ball','mein Handtuch','am Sportplatz','in der Turnhalle','neben der Schule','Der Rasen ist vom Regen zu nass.','Der Ball ist beim Training geplatzt.','Die Schiedsrichterin ist verreist.'],
 ['die Fahrradtour','Dienstag','Donnerstag','meinen Helm','meine Karte','meine Pumpe','am Rathaus','vor der Brücke','am See','Auf der alten Strecke liegt ein umgestürzter Baum.','Die Fahrräder wurden verkauft.','Der See ist zum Baden geschlossen.'],
 ['die Kochstunde','Freitag','Montag','mein Rezeptheft','meinen Löffel','meine Mütze','in der Schulküche','im Jugendzentrum','im Supermarkt','Der Herd in der Schule funktioniert nicht.','Die Köchin fährt ins Ausland.','Die Milch ist ausgegangen.'],
 ['das Schachtraining','Sonntag','Mittwoch','meine Uhr','mein Schachbrett','meine Tasche','im Vereinsheim','in der Bibliothek','im Park','Der Vereinsraum wird gestrichen.','Die Figuren sind verschwunden.','Das Training ist zu teuer.'],
 ['die Wanderung','Samstag','Freitag','meine Regenjacke','meine Wasserflasche','meine Schuhe','vor dem Rathaus','am Waldeingang','an der Kirche','Für Samstag ist starker Wind vorhergesagt.','Ein Restaurant hat geschlossen.','Wir haben keine Wanderkarten.'],
 ['den Sprachabend','Montag','Mittwoch','meinen Wortschatzblock','meine Kopfhörer','mein Ladekabel','im Schulsaal','im Kulturhaus','in der Mensa','Eine Austauschgruppe kommt erst am Mittwoch an.','Wir können keinen deutschen Film finden.','Die Lehrbücher sind zu teuer.'],
 ['das Fototreffen','Freitag','Sonntag','meinen Akku','meine Kamera','mein Stativ','am Aussichtsturm','an der alten Brücke','im Bahnhof','Das Fotomotiv ist nur sonntags beleuchtet.','Der Turm wurde verkauft.','Die Kamera ist verboten.'],
 ['die Theaterprobe','Dienstag','Mittwoch','mein Textheft','meine Jacke','mein Kostüm','an der Bühne','im Gemeindesaal','im Schulhof','Auf der Bühne wird ein neuer Vorhang montiert.','Die Aufführung wurde abgesagt.','Alle Zuschauer sind schon da.'],
 ['den Schwimmkurs','Mittwoch','Donnerstag','meine Badekappe','meine Brille','mein Handtuch','im Hallenbad','am Freibad','in der Turnhalle','Das Hallenbad wird gründlich gereinigt.','Das Wasser im Freibad ist zu kalt.','Der Trainer hat seine Uhr verloren.'],
 ['den Bücherflohmarkt','Samstag','Dienstag','meine Einkaufstasche','mein Portemonnaie','meinen Regenschirm','auf dem Schulhof','in der Stadtbibliothek','am Ufer','Auf dem Schulhof steht gerade ein großes Zelt.','Niemand hat Bücher gebracht.','Das Wetter wird viel zu heiß.'],
 ['die Garten-AG','Montag','Donnerstag','meine kleine Schaufel','meine Handschuhe','meinen Hut','im Gewächshaus','an den Hochbeeten','im Klassenzimmer','Die Pflanzen kommen erst am Donnerstag an.','Das Gewächshaus wird abgerissen.','Die Hochbeete sind zu voll.'],
 ['die Tanzstunde','Freitag','Dienstag','meine Turnschuhe','meine Wasserflasche','meinen Schlüssel','im Tanzsaal','im Sportzentrum','am Park','Der Boden im alten Saal wird erneuert.','Unsere Musik ist verloren gegangen.','Der Kurs ist ausgebucht.'],
 ['die Projektmesse','Mittwoch','Freitag','mein Plakat','mein Modell','meinen Computer','am Haupteingang','in der großen Halle','vor der Bäckerei','Zwei Arbeitsgruppen bauen ihre Modelle erst am Donnerstag auf.','Es gibt keine Besucher mehr.','Das Gebäude ist zu klein.'],
 ['den Filmabend','Sonntag','Samstag','meine Eintrittskarte','meine Brille','meine Jacke','im kleinen Kino','im Freiluftkino','vor der Schule','Am Sonntag spielt im kleinen Kino eine Band.','Der Film ist noch nicht fertig.','Das Wetter am Samstag ist schlechter.'],
 ['die Lesung','Dienstag','Donnerstag','mein Buch','meinen Bleistift','meinen Rucksack','im Lesesaal','im Buchladen','am Spielplatz','Die Autorin besucht die Stadt erst am Donnerstag.','Alle Bücher wurden verkauft.','Die Straßen sind gesperrt.'],
 ['die Museumsführung','Montag','Freitag','meinen Schülerausweis','meine Kamera','meine Tasche','in der Eingangshalle','vor dem Nebeneingang','am Brunnen','Der große Eingang ist wegen einer Reparatur geschlossen.','Heute gibt es keine Ausstellung.','Die Museumsführerin kennt den Weg nicht.'],
 ['den Erste-Hilfe-Kurs','Donnerstag','Samstag','mein Übungsheft','meinen Pullover','meine Uhr','im Klassenzimmer','im Rotkreuzhaus','in der Bäckerei','Die Trainer kommen am Donnerstag nicht rechtzeitig zurück.','Die Übungspuppen sind zu groß.','Alle Teilnehmer möchten draußen üben.'],
 ['den Bastelnachmittag','Samstag','Sonntag','meine Schere','meinen Klebstoff','mein Papier','in der Bücherei','im Werkraum','vor dem Rathaus','Am Samstag ist der Werkraum noch belegt.','Es fehlen alle Materialien.','Die Bibliothek hat ein neues Buch.'],
 ['die Stadtrallye','Freitag','Mittwoch','meine Stadtkarte','meinen Schülerausweis','meinen Kompass','am Marktplatz','am alten Tor','am Bahnhof','Der Markt wird am Mittwoch umgebaut.','Der Bahnhof ist zu weit weg.','Wir wollen gar nicht zu Fuß gehen.'],
 ['die Volleyballprobe','Donnerstag','Montag','meine Knieschoner','meinen Ball','meinen Pullover','in der kleinen Halle','auf dem Sandplatz','vor dem Hallenbad','Die kleine Halle braucht einen neuen Boden.','Es gibt keinen Ball mehr.','Die Mannschaft ist zu groß.'],
 ['den Computerkurs','Montag','Samstag','meinen USB-Stick','mein Notebook','meine Maus','im Medienraum','im Lernzentrum','im Computerladen','Der Medienraum erhält in dieser Woche neue Geräte.','Das Internet gibt es nicht mehr.','Alle Computer wurden verschenkt.'],
 ['das Sommerfest','Donnerstag','Sonntag','meinen Sonnenhut','meinen Rucksack','meine Sonnenbrille','auf der Wiese','im Innenhof','vor der Sporthalle','Die Wiese ist nach dem Regen noch sumpfig.','Alle Gäste fahren am Sonntag weg.','Der Innenhof ist geschlossen.'],
];
type SurveyProfile=[hometown:string,age:string,hobby:string,subject:string,pet:string,job:string];
const profiles:SurveyProfile[]=[
 ['Bremen','vierzehn','Zeichnen','Mathematik','Katze','Ärztin'],['Dresden','fünfzehn','Schwimmen','Geschichte','Hund','Ingenieur'],
 ['Fulda','sechzehn','Tanzen','Biologie','Kaninchen','Architektin'],['Mainz','dreizehn','Lesen','Deutsch','Hamster','Gärtner'],
 ['Rostock','achtzehn','Klettern','Geografie','Wellensittich','Fotografin'],['Erfurt','siebzehn','Kochen','Chemie','Meerschweinchen','Bäcker'],
 ['Münster','vierzehn','Radfahren','Physik','Schildkröte','Tierärztin'],['Kassel','fünfzehn','Singen','Musik','Pferd','Lehrer'],
 ['Augsburg','sechzehn','Theaterspielen','Kunst','Katze','Schauspielerin'],['Lübeck','dreizehn','Zeichnen','Informatik','Hund','Designer'],
 ['Ulm','achtzehn','Gärtnern','Biologie','Kaninchen','Biologin'],['Potsdam','siebzehn','Fotografieren','Geschichte','Hamster','Journalist'],
 ['Jena','vierzehn','Wandern','Geografie','Wellensittich','Försterin'],['Trier','fünfzehn','Reiten','Deutsch','Meerschweinchen','Pilot'],
 ['Bonn','sechzehn','Schachspielen','Mathematik','Fisch','Programmiererin'],['Freiburg','dreizehn','Basteln','Kunst','Schildkröte','Tischler'],
 ['Halle','achtzehn','Laufen','Physik','Hund','Feuerwehrfrau'],['Kiel','siebzehn','Segeln','Chemie','Katze','Chemiker'],
 ['Weimar','vierzehn','Trommeln','Musik','Kaninchen','Musikerin'],['Gera','fünfzehn','Skaten','Informatik','Fisch','Mechaniker'],
 ['Passau','sechzehn','Nähen','Deutsch','Hamster','Schneiderin'],['Rosenheim','dreizehn','Turnen','Mathematik','Pferd','Sportlehrer'],
 ['Regensburg','achtzehn','Musizieren','Geschichte','Schildkröte','Dolmetscherin'],['Marburg','siebzehn','Backen','Chemie','Hund','Konditor'],
 ['Konstanz','vierzehn','Paddeln','Geografie','Wellensittich','Geografin'],
];
function ogeListening(n:number):Task[]{
  const a=wrap(appointments,n),[activity,oldDay,day,forgot,objA,objB,oldPlace,place,otherPlace,why,whyA,whyB]=a;
  // Four distinct recordings with deliberate distractors that are explicitly rejected.
  const recordings=[
    heard(choice(1,'Аудирование · дата','An welchem Wochentag findet die Veranstaltung jetzt statt?',day,[oldDay,wrap(['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'].filter(x=>x!==day&&x!==oldDay),n)],n+1,'В записи исходный день заменён окончательным.'),'A: Hast du die Nachricht bekommen? Wir haben '+activity+' verschoben. '+oldDay+' geht leider nicht.\nB: Wann treffen wir uns dann?\nA: Am '+day+'. Ich werde allen gleich Bescheid sagen.'),
    heard(choice(2,'Аудирование · предмет','Was hat die Person zu Hause vergessen?',forgot,[objA,objB],n+2,'Сначала названы имеющиеся вещи, затем забытый предмет.'),'A: Hast du für '+activity+' alles dabei?\nB: Ich habe '+objA+' und '+objB+' eingepackt. Aber '+forgot+' habe ich zu Hause vergessen.\nA: Dann holen wir das noch schnell.'),
    heard(choice(3,'Аудирование · место','Wo sollen sich die Jugendlichen tatsächlich treffen?',place,[oldPlace,otherPlace],n+3,'Последнее указание заменяет первоначальное.'),'A: Treffen wir uns wie immer '+oldPlace+'?\nB: Nein, heute warten wir '+place+'. Bitte warte auch nicht '+otherPlace+', dort ist niemand aus unserer Gruppe.\nA: Gut, ich weiß jetzt Bescheid.'),
    heard(choice(4,'Аудирование · причина','Warum wurde der ursprüngliche Plan geändert?',why,[whyA,whyB],n+4,'Названа фактическая причина изменения.'),'A: Warum machen wir '+activity+' nicht wie geplant?\nB: '+why+'\nA: Dann müssen wir uns an die neuen Angaben halten.'),
  ];
  const fs=records(n+5,6);
  const five=matching(5,'Аудирование · основная мысль','Прослушайте пять высказываний A–E. Выберите подходящие заголовки; один из шести лишний.',fs.slice(0,5).map(r=>r[2]+' '+r[3]+' '+r[6]),fs.slice(0,5).map(r=>r[8]),fs[5]![8],n+5,5,true);
  const p=wrap(profiles,n+7),person=wrap(names,n+7);
  const fields=['Wohnort','Alter (словом на немецком)','Hobby','Lieblingsfach','Haustier','Berufswunsch'];
  const audio='Reporter: Heute lernen wir '+person+' kennen. Wo wohnst du?\nGast: In '+p[0]+'.\nReporter: Wie alt bist du?\nGast: '+p[1]+'.\nReporter: Was machst du gern in deiner Freizeit?\nGast: Mein Hobby ist '+p[2]+'.\nReporter: Und welches Schulfach magst du am liebsten?\nGast: '+p[3]+' ist mein Lieblingsfach.\nReporter: Was für ein Haustier hast du?\nGast: '+p[4]+'. Ich kümmere mich jeden Tag um mein Tier.\nReporter: Welchen Beruf möchtest du später haben?\nGast: Mein Wunschberuf ist '+p[5]+'.';
  const table=list(fields.map((f,i)=>f+' — '+String(6+i)+': ______'));
  return [...recordings,five,...fields.map((field,k)=>heard(short(6+k,'Аудирование · заполнение таблицы','Общая аудиозапись №6–11. Заполните только поле '+(6+k)+' ('+field+'), одним немецким словом.\n'+table,p[k]!,field+': '+p[k]+'. Ответ непосредственно указан в записи.'),audio))];
}
function ogeReading(n:number):Task[]{
 const fs=records(n+11,7);
 const q=fs.slice(0,6).map(r=>paraphrases[reports.indexOf(r)]![3]);
 const match=matching(12,'Чтение · поиск информации','Определите, какой вопрос относится к каждой заметке A–F. Один вопрос лишний.',fs.slice(0,6).map(r=>[r[2],r[3],r[4],r[5],r[6]].join(' ')),q,paraphrases[reports.indexOf(fs[6]!)]![3],n+12,6);
 const r=wrap(reports,n+20),rows=statements(r,n+127);
 const passage='Das Projekt „'+r[0]+'“ wurde '+r[1]+' organisiert. '+r[2]+' Deshalb wollte eine Gruppe zunächst mit einem kleinen Versuch beginnen. Dafür brauchte sie keine teure endgültige Lösung. '+r[3]+' Kurz danach gab es ein Problem. '+r[4]+' Die Mitglieder fragten die Nutzer nach ihrer Meinung. '+r[5]+' Danach geschah etwas Erfreuliches: '+r[6]+' Die Arbeit war damit nicht für immer beendet, aber der erste Versuch hatte sich gelohnt. Die Gruppe fand das Ergebnis wichtiger als die Anzahl ihrer Treffen. Ihr Rat lautet: „'+r[7]+'“';
 return [match,...rows.map(([sentence,key,why],i)=>({...short(13+i,'Чтение · верно, неверно, не сказано','Общий текст №13–19:\n'+passage+'\n\n'+sentence+'\n1) Richtig\n2) Falsch\n3) Steht nicht im Text',String(key),why),options:['1','2','3']}))];
}

type Gap=[sentence:string,cue:string,key:string,why:string];
const grammar:Gap[]=[
 ['Gestern _____ der Zug nach einer kurzen technischen Störung endlich an.','KOMMEN','kam','Präteritum: kam … an.'],
 ['Nach drei Monaten kann ich jetzt deutlich _____ Deutsch sprechen als am Anfang.','GUT','besser','Komparativ von gut: besser.'],
 ['Die Verkäuferin legte die _____ Bücher sorgfältig ins Regal zurück.','ALT','alten','Nach die (Plural) folgt die schwache Endung -en.'],
 ['Vor der Tür standen zwei _____, die auf ihre Eltern warteten.','KIND','Kinder','Plural ohne Artikel: Kinder.'],
 ['Auf dem Tisch liegt der Schlüssel meines _____, der gerade verreist ist.','BRUDER','Bruders','Genitiv Singular nach meines: Bruders.'],
 ['Wir danken _____ für deine Hilfe.','DU','dir','Danken verlangt Dativ: dir.'],
 ['Die Klassenfahrt _____ gestern wegen Glatteis abgesagt.','WERDEN','wurde','Präteritum des Vorgangspassivs: wurde abgesagt.'],
 ['Der Nachbar hat mir ein Buch _____, das ich morgen zurückgebe.','LEIHEN','geliehen','Perfekt: hat geliehen.'],
 ['Das ist die _____ Etage; darunter liegen der zweite und der erste Stock.','DREI','dritte','Ordinalzahl mit Artikel die: dritte.'],
 ['Morgen _____ ihr früher aufstehen, denn der Bus fährt um sechs.','MÜSSEN','müsst','Modalverb Präsens für ihr: müsst.'],
 ['Anna nahm ihre _____ Jacke aus dem Schrank, die andere war noch nass.','TROCKEN','trockene','Akkusativ Singular feminin nach ihre: trockene.'],
 ['Falls ich morgen mehr Zeit _____, würde ich dir beim Umzug helfen; leider arbeite ich bis spät.','HABEN','hätte','Irrealer Konditionalsatz: Konjunktiv II hätte.'],
 ['Die Haustür war offen, und die Kinder liefen schnell zu _____ Mutter.','IHR','ihrer','Zu verlangt Dativ feminin: ihrer.'],
 ['Die Besucher _____ den Vortrag gestern mit großem Interesse.','VERFOLGEN','verfolgten','Präteritum, schwaches Verb, Plural: verfolgten.'],
 ['Die Tasche gehörte _____, nicht unserem Nachbarn.','WIR','uns','Gehören steht mit Dativ: uns.'],
 ['Mit einem _____ Lineal kann man die Zeichnung genauer anfertigen.','LANG','langen','Nach einem (Dativ Neutrum) Endung -en.'],
 ['Ich _____ den Film vorgestern gemeinsam mit zwei Freunden.','SEHEN','sah','Unregelmäßiges Präteritum von sehen: sah.'],
 ['Im Winter sind die Tage _____ als im Sommer.','KURZ','kürzer','Komparativ mit Umlaut: kürzer.'],
 ['Für die neue Ausstellung wurden fünf _____ aus dem Archiv geholt.','FOTO','Fotos','Fremdwortplural auf -s: Fotos.'],
 ['Beim Frühstück _____ meine Schwester jeden Morgen eine Tasse Tee.','TRINKEN','trinkt','Präsens, 3. Person Singular: trinkt.'],
 ['In der _____ Minute fiel endlich das erste Tor; vierzehn Minuten waren schon vorbei.','FÜNFZEHN','fünfzehnten','Ordinalzahl im Dativ nach der: fünfzehnten.'],
 ['Nach der langen Wanderung haben sich die Jugendlichen im Hotel _____.','AUSRUHEN','ausgeruht','Trennbares Verb im Partizip II: ausgeruht.'],
 ['Wir sind leider zu spät: Als wir gestern ankamen, war der Bus bereits _____.','ABFAHREN','abgefahren','Plusquamperfekt mit sein, trennbares Verb: abgefahren.'],
 ['Einen _____ Apfel kann man für den Versuch nicht gebrauchen.','FAUL','faulen','Maskulin Akkusativ nach einen: faulen.'],
 ['Vor vierzig Jahren _____ in dieser Straße noch eine kleine Buchhandlung.','STEHEN','stand','Präteritum von stehen: stand.'],
 ['Die Teilnehmerinnen _____ sich bereits angemeldet; ihre Anmeldungen sind jetzt im System.','HABEN','haben','Hilfsverb im Perfekt, 3. Person Plural: haben.'],
 ['Dieser Weg ist der _____ von allen, er dauert nur fünf Minuten.','SCHNELL','schnellste','Superlativ im Nominativ maskulin nach der: schnellste.'],
 ['Ich zeigte _____ die Fotos, damit ihr die Bilder selbst vergleichen konntet.','IHR','euch','Personalpronomen Dativ zu ihr: euch.'],
 ['Im Herbst sammeln wir die bunten _____ für ein Herbarium.','BLATT','Blätter','Plural mit Umlaut und -er: Blätter.'],
 ['Er _____ in der vergangenen Woche an fünf Tagen mit dem Rad zur Arbeit.','FAHREN','fuhr','Präteritum von fahren: fuhr.'],
 ['Die Kinder haben sich sehr über die kleinen Geschenke _____.','FREUEN','gefreut','Perfekt: sich gefreut.'],
 ['Am _____ August beginnt die Reise; das ist genau der Tag nach dem neunten.','ZEHN','zehnten','Ordinalzahl nach am: zehnten.'],
 ['Könntest du mir bitte sagen, welche _____ heute im Museum gezeigt werden?','GEMÄLDE','Gemälde','Plural von Gemälde bleibt unverändert.'],
 ['Mit frisch _____ Brot schmeckt die Suppe besonders gut.','BACKEN','gebackenem','Partizip als Adjektiv im Dativ Neutrum ohne Artikel: gebackenem.'],
 ['Der Hund _____ bei dem Gewitter gestern Abend sehr laut.','BELLEN','bellte','Präteritum des schwachen Verbs: bellte.'],
 ['Wenn es wärmer _____, könnten wir jetzt draußen sitzen; leider ist es sehr kalt.','SEIN','wäre','Irreale Gegenwart: Konjunktiv II wäre.'],
 ['Im Laden sah ich gestern eine Frau, _____ Tochter in meiner Klasse ist.','DIE','deren','Relativpronomen, Genitiv feminin: deren.'],
 ['Die neue Straße ist viel _____ als die alte, daher können dort zwei Busse nebeneinander fahren.','BREIT','breiter','Komparativ: breiter.'],
 ['Mein Cousin hat sich gestern _____ Hand gebrochen.','SEIN','seine','Akkusativ feminin nach Possessivartikel: seine.'],
 ['Auf _____ belebten Platz ist sonntags immer ein Markt.','DIESER','diesem','Lokales auf + Dativ maskulin: diesem.'],
 ['Der Mechaniker _____ gestern zwei Stunden lang an meinem Fahrrad.','ARBEITEN','arbeitete','Präteritum mit -ete nach Stamm auf -t: arbeitete.'],
 ['Drei _____ waren beim Experiment mit Wasser gefüllt.','GLAS','Gläser','Plural mit Umlaut und -er: Gläser.'],
 ['Die Kinder spielten auf der Wiese, während die Erwachsenen unter den großen _____ saßen.','BAUM','Bäumen','Dativ Plural nach unter bei Ortsangabe: Bäumen.'],
 ['Die beiden _____ Schüler bekamen eine besondere Aufgabe.','NEU','neuen','Schwache Endung nach die beiden: neuen.'],
 ['Bis zum Abend gestern waren alle Briefe bereits _____.','SCHREIBEN','geschrieben','Partizip II von schreiben: geschrieben.'],
 ['Du bist jetzt in der siebten Klasse: Wann _____ du derzeit normalerweise nach der Schule nach Hause?','GEHEN','gehst','Präsens 2. Person Singular: gehst.'],
 ['Die Stunde in der _____ Klasse folgt unmittelbar auf die zweite Klasse.','DREI','dritten','Dativ Singular feminin nach der: dritten.'],
 ['Zuletzt _____ die ganze Familie beim Abendessen zusammengesessen.','HABEN','hat','Hilfsverb im Perfekt, 3. Person Singular: hat.'],
 ['Die Bergsteigerin _____ gestern den Gipfel noch vor Sonnenuntergang.','ERREICHEN','erreichte','Untrennbares schwaches Verb, Präteritum: erreichte.'],
 ['Mein Freund war nach dem Wettkampf _____ als ich.','MÜDE','müder','Komparativ: müder.'],
];
const derivatives:Gap[]=[
 ['Die regelmäßige _____ des Geräts verhindert viele Störungen.','WARTEN','Wartung','Nominalisierung auf -ung: Wartung.'],
 ['Ein _____ kann bei klarer Nacht viele Sterne mit seinem Fernrohr beobachten.','ASTRONOMIE','Astronom','Maskulines Personenwort: Astronom.'],
 ['Die Eisfläche war so dünn, dass es _____ gewesen wäre, sie zu betreten.','GEFAHR','gefährlich','Adjektiv durch Suffix -lich und Umlaut: gefährlich.'],
 ['Die _____ des Parks dauerte wegen des trockenen Sommers besonders lange.','BEWÄSSERN','Bewässerung','Substantiv auf -ung.'],
 ['Der _____ des Hauses wohnt selbst im oberen Stockwerk.','BESITZEN','Besitzer','Personenbezeichnung zu besitzen: Besitzer.'],
 ['Die _____ der Bewerber dauerte zwei Stunden.','AUSWÄHLEN','Auswahl','Substantiv zu auswählen: Auswahl.'],
 ['Die Teilnahme an der Aktion war völlig _____; niemand wurde dazu verpflichtet.','FREIWILLIGKEIT','freiwillig','Ableitung des Adjektivs durch Weglassen von -keit.'],
 ['Die beiden Entwürfe haben eine auffallende _____: Beide folgen demselben Grundriss.','ÄHNLICH','Ähnlichkeit','Abstraktes Substantiv auf -keit.'],
 ['Die Wanderjacke war _____ und hielt deshalb auch einem starken Regenschauer stand.','WASSERDICHTHEIT','wasserdicht','Adjektiv durch Weglassen des Suffixes -heit.'],
 ['Eine _____ überprüft die technischen Zeichnungen in einem Architekturbüro.','ARCHITEKT','Architektin','Weibliche Personenbezeichnung auf -in.'],
 ['Die _____ aller Messergebnisse war wichtig für den Bericht.','GENAU','Genauigkeit','Substantiv auf -igkeit.'],
 ['Für diese Aufgabe braucht man eine große _____, denn die Einzelheiten sind leicht zu verwechseln.','AUFMERKSAM','Aufmerksamkeit','Abstraktes Substantiv auf -keit.'],
 ['Die _____ der neuen Mitglieder fand im großen Saal statt.','BEGRÜSSEN','Begrüßung','Substantiv auf -ung.'],
 ['Die Erklärung der Regel war _____ und präzise; alle konnten sie sofort verstehen.','VERSTEHEN','verständlich','Adjektiv verständlich als prädikative Form; auch verstehbar ist semantisch und grammatisch möglich.'],
 ['Der _____ der zwei Entwürfe zeigte große Unterschiede.','VERGLEICHEN','Vergleich','Nominalisierung zu vergleichen.'],
 ['Die _____ des Wasserstands wurde jeden Morgen wiederholt.','MESSEN','Messung','Verbalabstraktum auf -ung.'],
 ['Das Brot war frisch und sehr _____.','SCHMECKEN','schmackhaft','Adjektiv schmackhaft.'],
 ['Die Reise war wegen guter Planung ausgesprochen _____.','ERFOLG','erfolgreich','Adjektiv auf -reich: erfolgreich.'],
 ['Die _____ der neuen Ausstellung findet morgen in der Stadtbibliothek statt.','ERÖFFNEN','Eröffnung','Substantiv auf -ung.'],
 ['Das Team musste eine wichtige _____ über den nächsten Versuch treffen.','ENTSCHEIDEN','Entscheidung','Feste Verbindung: eine Entscheidung treffen.'],
 ['Für den Ausflug war eine schriftliche _____ der Eltern erforderlich.','GENEHMIGEN','Genehmigung','Substantiv auf -ung.'],
 ['Die _____ der Pflanzen erfolgt meist im Frühling.','VERMEHREN','Vermehrung','Substantiv zu vermehren.'],
 ['Das kleine Café hatte eine besonders _____ Atmosphäre, in der wir uns wohlfühlten.','GEMÜT','gemütliche','Adjektiv gemütlich + Endung -e.'],
 ['Die _____ der alten Brücke hat den Fußgängern sehr geholfen.','ERNEUERN','Erneuerung','Substantiv auf -ung.'],
 ['Die Fachfrau überprüfte die _____ des Wassers, weil niemand Verunreinigungen riskieren wollte.','REIN','Reinheit','Abstraktes Substantiv auf -heit.'],
 ['Dem Touristen gefiel die _____ der einheimischen Bevölkerung, die ihm freundlich half.','FREUNDLICH','Freundlichkeit','Abstraktes Substantiv auf -keit.'],
 ['Das Team entwickelte mit viel _____ eine ungewöhnliche Idee.','KREATIV','Kreativität','Substantiv auf -ität.'],
 ['Die _____ des Umbaus dauerte mehrere Wochen.','PLANEN','Planung','Substantiv auf -ung.'],
 ['Die _____ der Schüler besteht aus fünf gewählten Mitgliedern und informiert über bevorstehende Schulfeste.','VERTRETEN','Vertretung','Substantiv auf -ung.'],
 ['Der freiwillige Helfer übernahm die _____ für den Büchertausch.','VERANTWORTLICH','Verantwortung','Feste Verbindung: Verantwortung übernehmen.'],
 ['Nach der langen Pause fand eine _____ des Wortschatzes statt.','WIEDERHOLEN','Wiederholung','Nominalisierung mit -ung.'],
 ['Die _____ der Gäste mit dem Kurs wurde in einem kurzen Fragebogen ermittelt.','ZUFRIEDEN','Zufriedenheit','Substantiv auf -heit.'],
 ['Es ist _____, jedes winzige Detail aufzuschreiben; die wichtigsten Angaben genügen.','NÖTIG','unnötig','Negation durch Präfix un-.'],
 ['Eine ausgebildete _____ verfasst Fachartikel über die Wirtschaft.','JOURNALISMUS','Journalistin','Weibliche Personenbezeichnung zu Journalismus.'],
 ['Die neue Halle ist endlich für Rollstuhlfahrer _____.','ZUGANG','zugänglich','Adjektiv zugänglich.'],
 ['Die Gruppe war nach der gelungenen Aufführung sehr _____.','GLÜCK','glücklich','Adjektiv durch Suffix -lich.'],
 ['Wir brauchen eine _____ Erklärung, weil viele Anfänger teilnehmen.','EINFACHHEIT','einfache','Adjektiv einfach mit Endung -e.'],
 ['Eine _____ des Systems war leider nicht möglich, weil keine Ersatzteile vorhanden waren.','REPARIEREN','Reparatur','Nomen Reparatur zu reparieren.'],
 ['Die Schülerin machte mit viel _____ noch einen neuen Versuch, obwohl sie müde war.','GEDULDIG','Geduld','Nominales Grundwort Geduld.'],
 ['Die _____ der Räume ist gut gelungen; sie sehen jetzt ganz anders aus.','GESTALTEN','Gestaltung','Substantiv auf -ung.'],
];
type Lex=[sentence:string,right:string,wrong:string[],why:string];
const lexical:Lex[]=[
 ['Die Jugendlichen wollten gemeinsam eine Entscheidung _____.','treffen',['nehmen','legen','ziehen'],'eine Entscheidung treffen'],
 ['Der Schüler nahm an der Veranstaltung _____.','teil',['mit','vor','aus'],'an etwas teilnehmen'],
 ['Wir haben die Erfahrungen in einem kurzen Bericht _____gehalten.','fest',['aus','an','vor'],'festhalten = dokumentieren'],
 ['Die Lehrerin machte uns auf einen wichtigen Unterschied _____.','aufmerksam',['bereit','abhängig','bekannt'],'jemanden auf etwas aufmerksam machen'],
 ['Beim Gespräch kam es _____ einem Missverständnis.','zu',['aus','bei','auf'],'zu etwas kommen'],
 ['Die Gruppenarbeit fand bei den Teilnehmern großen _____.','Anklang',['Antrag','Anlauf','Anstoß'],'Anklang finden = gut aufgenommen werden'],
 ['Die Jugendlichen mussten auf die Wetterbedingungen Rücksicht _____.','nehmen',['bringen','stellen','ziehen'],'Rücksicht nehmen auf'],
 ['Das Projekt erreichte alle Ziele, und die Teilnehmer waren sich einig, dass es _____ war.','erfolgreich',['vergeblich','zufällig','überflüssig'],'Контекст подчёркивает общий вклад и достижение результата.'],
 ['Das Team legte großen _____ auf nachvollziehbare Ergebnisse.','Wert',['Teil','Sinn','Grund'],'Wert legen auf'],
 ['Als die Tür verschlossen war, suchten wir nach einer _____.','Alternative',['Auskunft','Anmeldung','Anleitung'],'Alternative = andere Möglichkeit'],
 ['Die Klasse stellte gestern eine Reihe von Fragen, die damit in Zusammenhang _____.','standen',['lagen','saßen','gingen'],'in Zusammenhang stehen'],
 ['Die Schüler kamen zu dem _____, dass sie weitere Daten brauchten.','Schluss',['Zweck','Beginn','Wunsch'],'zu dem Schluss kommen'],
 ['Die Ergebnisse wurden den Besuchern zur Verfügung _____.','gestellt',['gelegt','gebracht','gesetzt'],'zur Verfügung stellen'],
 ['Mit einer zweiten Messung konnten wir den Fehler erstmals eindeutig _____.','entdecken',['begehen','erheben','abholen'],'einen Fehler entdecken'],
 ['Nach dem Test zogen wir eine wichtige Lehre _____ dem Vorfall.','aus',['auf','bei','an'],'eine Lehre aus etwas ziehen'],
 ['Die Schüler boten an, beim Aufbau zu _____.','helfen',['lehren','erlauben','schicken'],'anbieten zu helfen'],
 ['Eine kurze Probe kam uns _____: Wir konnten den Fehler noch berichtigen.','zugute',['vorbei','zuvor','zurück'],'jemandem zugute kommen'],
 ['Die Organisatoren übernahmen die Verantwortung _____ die Sicherheit.','für',['durch','mit','an'],'Verantwortung für etwas übernehmen'],
 ['Der Vortrag übertraf alle unsere _____.','Erwartungen',['Vorgänge','Vorhaben','Erklärungen'],'Erwartungen übertreffen'],
 ['Die Bibliothek führte die neue Regel im September zum ersten Mal _____.','ein',['aus','auf','her'],'eine Regel einführen'],
 ['Viele Jugendliche interessierten sich _____ den Workshop.','für',['mit','an','von'],'sich für etwas interessieren'],
 ['Es gelang uns, das Problem aus einer anderen Perspektive zu _____.','betrachten',['verlangen','gestatten','befragen'],'etwas aus einer Perspektive betrachten'],
 ['Alle Beteiligten mussten ihre Termine miteinander _____.','abstimmen',['abgeben','abbauen','abheben'],'Termine abstimmen'],
 ['Die Folgen des Fehlers wurden erst nach einigen Tagen _____.','sichtbar',['essbar','hörig','berühmt'],'sichtbar werden = erkennbar werden'],
 ['Bei der Probe fiel ein Problem _____ Gewicht.','ins',['ans','aufs','durchs'],'ins Gewicht fallen = bedeutsam sein'],
 ['Die Gruppe konnte mit der Lösung einen Beitrag zum Umweltschutz _____.','leisten',['liefern','stellen','legen'],'einen Beitrag leisten'],
 ['Wir wollten die unterschiedlichen Ursachen sorgfältig _____.','untersuchen',['ausgeben','unterhalten','bestellen'],'Ursachen untersuchen'],
 ['Die neuen Informationen standen uns sofort zur _____.','Verfügung',['Verantwortung','Vermietung','Verwendung'],'zur Verfügung stehen'],
 ['Ein günstiger Ausgang hing _____ genauer Vorbereitung ab.','von',['bei','auf','durch'],'abhängen von'],
 ['Beide Teams einigten sich _____ einen gemeinsamen Termin.','auf',['für','mit','über'],'sich auf etwas einigen'],
 ['Das Thema wurde in einer späteren Sitzung erneut zur Sprache _____.','gebracht',['gelegt','genommen','gestellt'],'etwas zur Sprache bringen'],
 ['Die Lehrerin bat die Schüler darum, sich rechtzeitig für den Kurs _____.','anzumelden',['abzuholen','auszuziehen','aufzuschließen'],'sich für einen Kurs anmelden'],
 ['Wir hielten es für sinnvoll, die Angaben noch einmal zu _____.','überprüfen',['überholen','überreden','übernachten'],'Angaben überprüfen'],
 ['Beim Ausfüllen des Formulars stießen wir _____ Schwierigkeiten.','auf',['an','aus','zur'],'auf Schwierigkeiten stoßen'],
 ['Die Gruppe setzte ihre Idee schließlich in die Tat _____.','um',['ein','aus','vor'],'eine Idee in die Tat umsetzen'],
 ['Der Fehler ließ sich auf einen bestimmten Arbeitsschritt _____.','zurückführen',['zurücknehmen','zurückgeben','zurückzahlen'],'etwas auf eine Ursache zurückführen'],
 ['In der Diskussion trat ein deutlicher Widerspruch _____.','zutage',['zugute','nachher','abends'],'zutage treten = sichtbar werden'],
 ['Der Zeitplan erwies sich als brauchbar, trotzdem mussten wir einige Einzelheiten _____.','anpassen',['anheben','anziehen','anrufen'],'Einzelheiten anpassen'],
 ['Die Klassenfahrt bot eine gute Gelegenheit, neue Kontakte zu _____.','knüpfen',['drehen','stricken','tragen'],'Kontakte knüpfen'],
 ['Die Zeitung berichtete über das Ergebnis, ohne eine falsche Behauptung in die Welt zu _____.','setzen',['legen','stellen','werfen'],'eine Behauptung in die Welt setzen'],
];
function grammarAndLex(e:Exam,n:number):Task[]{
 const is=e==='ege';
 function section(pool:Gap[],start:number,count:number,offset:number,wordFormation:boolean){
   const selected=Array.from({length:count},(_,i)=>wrap(pool,(n-1)*7+offset+i));
   const passage=selected.map(([s,c],i)=>s.replace(/_+/,'['+(start+i)+': '+c+']')).join('\n');
   return selected.map(([,cue,key,why],i)=>({...short(start+i,wordFormation?'Лексика · словообразование':'Грамматика · форма слова',
      (wordFormation?'Образуйте подходящее однокоренное слово':'Преобразуйте слово в нужную грамматическую форму')+' в одном из самостоятельных контекстов.\n\n'+passage+'\n\nТолько №'+(start+i)+': '+cue+'. Напишите одно слово.',
      key,'Ответ: '+key+'. '+why),...(key==='verständlich'?{answerAliases:['verstehbar']}:{ }),caseSensitive:false}));
 }
 const base=[...section(grammar,is?19:20,is?6:9,is?0:12,false),...section(derivatives,is?25:29,is?5:6,is?3:18,true)];
 if(!is)return base;
 const selected=Array.from({length:7},(_,i)=>wrap(lexical,(n-1)*7+i+9));
 const passage=selected.map(([s],i)=>s.replace('_____', '['+(30+i)+']')).join('\n');
 return [...base,...selected.map(([,key,wrong,why],i)=>choice(30+i,'Грамматика и лексика · словоупотребление','В каждой записи восстановите сочетание слов; ответьте только на №'+(30+i)+'.\n\n'+passage,key,wrong,n*193+i,why))];
}

type Theme=[topic:string,hobby:string,venue:string,motive:string,challenge:string,remedy:string,options:[string,string,string,string,string],newInfo:string,question1:string,question2:string,question3:string];
const themes:Theme[]=[
 ['Lesen','einen Krimi lesen','in der Bibliothek','Beim Lesen kann ich mich in andere Personen hineinversetzen.','Manche Bücher sind für Anfänger sprachlich recht schwierig.','Eine kurze Buchvorstellung hilft bei der Auswahl.',['Spannung','Neue Kenntnisse','Entspannung','Tipps von Freunden','Schöne Bilder'],'einem Lesewettbewerb','Wann findet der Wettbewerb statt?','Welche Bücher sind zugelassen?','Wie viele Personen dürfen mitmachen?'],
 ['Sport','Volleyball spielen','in der Turnhalle','Beim Training lerne ich, mich auf andere zu verlassen.','Sportvereine sind nicht für alle Familien leicht erreichbar.','Die Schule könnte offene Trainingsstunden anbieten.',['Gesundheit','Teamgeist','Spaß','Neue Freunde','Wettkämpfe'],'einem Sportfest','Welche Sportarten werden angeboten?','Muss man sich vorher anmelden?','Gibt es einen Treffpunkt?'],
 ['Kochen','ein Nudelgericht zubereiten','in unserer Schulküche','Ich kann beim Kochen selbst etwas Nützliches herstellen.','Nicht jeder Jugendliche kennt den sicheren Umgang mit Küchengeräten.','Ein Einführungskurs mit einfachen Rezepten macht den Einstieg sicherer.',['Gesundes Essen','Kosten sparen','Kreativität','Familientraditionen','Gemeinsame Mahlzeiten'],'einem Kochkurs','Welche Gerichte bereitet ihr zu?','Wie teuer ist die Teilnahme?','Welche Zutaten muss man mitbringen?'],
 ['Umweltschutz','einen Pflanzkübel anlegen','im Gemeinschaftsgarten','Ich finde es motivierend, sichtbare Verbesserungen zu erreichen.','Mülltrennung ist an manchen öffentlichen Orten schlecht erklärt.','Einheitliche Symbole an den Behältern können helfen.',['Müll vermeiden','Energie sparen','Natur beobachten','Öfter Rad fahren','Pflanzen pflegen'],'einer Umweltaktion','Wo versammelt ihr euch?','Welche Ausrüstung braucht man?','Wie lange dauert die Aktion?'],
 ['Musik','ein Lied einüben','im Musikraum','Musik macht es leichter, Gefühle auszudrücken.','Viele Anfänger verlieren beim selbstständigen Üben schnell die Motivation.','Gemeinsame Proben geben ihnen regelmäßige Rückmeldungen.',['Entspannung','Selbst musizieren','Neue Stile','Konzerte','Mit Freunden singen'],'einem Konzert','Wer tritt auf?','Wie lange dauert das Konzert?','Wo bekommt man die Karten?'],
 ['Reisen','eine Stadt zu Fuß erkunden','am Bahnhof','Auf Reisen entdecke ich, wie unterschiedlich Menschen ihren Alltag gestalten.','Eine Reise kann für Jugendliche schnell zu teuer werden.','Gruppenfahrten mit günstigen öffentlichen Verkehrsmitteln sind eine Möglichkeit.',['Neue Orte','Andere Kulturen','Erholung','Natur','Freunde besuchen'],'einer Klassenfahrt','Welches Reiseziel habt ihr gewählt?','Wie reist ihr dorthin?','Was kostet die Fahrt?'],
 ['Fotografie','Landschaften fotografieren','im Stadtpark','Ich kann vertraute Orte mit einem neuen Blick betrachten.','Viele Neulinge achten zuerst nur auf teure Kameras.','Ein Kurs über Licht und Bildaufbau wäre günstiger und sinnvoller.',['Erinnerungen','Kreative Gestaltung','Natur','Menschen','Technik'],'einer Fotoausstellung','Wie lange ist die Ausstellung geöffnet?','Welche Motive werden gezeigt?','Darf man eigene Fotos einreichen?'],
 ['Fremdsprachen','ein kurzes Gespräch auf Deutsch führen','im Sprachklub','Fremdsprachen eröffnen mir den Zugang zu anderen Lebensweisen.','Manchen Lernenden fehlt ein Gesprächspartner.','Eine regelmäßige Tandemstunde kann echte Gespräche ermöglichen.',['Reisen','Berufliche Chancen','Medien verstehen','Neue Kontakte','Schule'],'einem Tandemprogramm','Welche Sprachen werden gesprochen?','Wie findet man einen Partner?','Wo trefft ihr euch?'],
 ['Theater','eine kurze Szene spielen','im Jugendtheater','Auf der Bühne kann ich lernen, deutlich und selbstbewusst zu sprechen.','Schüchterne Jugendliche haben anfangs Angst vor dem Publikum.','Kurze Rollen in einer kleinen Probegruppe senken die Hemmschwelle.',['Selbstvertrauen','Teamarbeit','Kreativität','Literatur','Bühnenbild'],'einer Theateraufführung','Welches Stück spielt ihr?','Wann beginnt die Aufführung?','Gibt es eine Pause?'],
 ['Programmieren','ein kleines Spiel programmieren','im Computerraum','Ich kann eine eigene Idee Schritt für Schritt in ein funktionierendes Programm verwandeln.','Anfänger wollen oft ein zu großes Projekt beginnen.','Eine Sammlung kleiner Testaufgaben macht den Weg überschaubar.',['Spiele entwickeln','Probleme lösen','Berufe kennenlernen','Mitgestalten','Daten auswerten'],'einem Programmierkurs','Welche Sprache wird dort gelernt?','Braucht man Vorkenntnisse?','Wie oft findet der Kurs statt?'],
 ['Gartenarbeit','ein Gemüsebeet pflegen','im Schulgarten','Im Garten sehe ich, wie sich geduldige Arbeit auswirkt.','In trockenen Sommern reicht das Regenwasser nicht immer aus.','Eine Planung mit robusten Pflanzen und einem Wasserspeicher kann helfen.',['Frische Ernte','Naturerlebnis','Bewegung','Gemeinschaft','Erholung'],'einer Pflanzaktion','Welche Pflanzen werden gesetzt?','Wer bringt die Werkzeuge mit?','Wann beginnt die Arbeit?'],
 ['Radfahren','eine Radtour unternehmen','auf dem Radweg','Mit dem Fahrrad bewege ich mich unabhängig und bleibe fit.','Nicht jede Strecke ist für Anfänger sicher.','Geführte Übungen auf ruhigen Wegen helfen beim Einstieg.',['Bewegung','Unabhängigkeit','Umwelt','Ausflüge','Sportliche Ziele'],'einer Fahrradtour','Wie lang ist die Strecke?','Wo startet ihr?','Gibt es unterwegs eine Pause?'],
 ['Naturkunde','Vögel beobachten','am Waldrand','Ich lerne dadurch, genauer hinzusehen und Geduld zu haben.','Viele Tiere lassen sich in der Nähe lauter Gruppen kaum beobachten.','Kleine Gruppen können sich mit Ruhe an geeignete Orte begeben.',['Tiere kennenlernen','Landschaften sehen','Entspannung','Forschung','Umweltbewusstsein'],'einer Führung im Wald','Welche Tiere kann man sehen?','Welche Kleidung braucht man?','Wer leitet die Führung?'],
 ['Schulzeitung','ein Interview schreiben','in der Redaktion','Ich kann interessante Fragen stellen und Informationen sorgfältig ordnen.','Ungeprüfte Gerüchte verbreiten sich schnell.','Eine zweite Quelle und ein transparenter Faktencheck sind hilfreich.',['Eigene Texte','Informationen prüfen','Interviews','Gestaltung','Zusammenarbeit'],'einer Redaktionssitzung','Welches Thema besprecht ihr?','Wer nimmt teil?','Kann ich einen Text vorschlagen?'],
 ['Handwerk','eine kleine Holzkiste bauen','in der Werkstatt','Beim Handwerken entsteht aus einer Idee ein sichtbarer Gegenstand.','Manche Werkzeuge sind für unerfahrene Jugendliche schwer zu benutzen.','Eine betreute Einführung mit Sicherheitsregeln ist notwendig.',['Praktische Fertigkeiten','Eigene Produkte','Reparaturen','Kreativität','Zusammenarbeit'],'einem Werkstattkurs','Was stellt ihr her?','Welche Werkzeuge stellt die Werkstatt bereit?','Wie viele Plätze gibt es?'],
 ['Schach','eine Schachpartie spielen','im Jugendzentrum','Ich kann verschiedene Möglichkeiten prüfen, bevor ich eine Entscheidung treffe.','Anfänger werden von sehr langen Partien leicht überfordert.','Kurze Übungen zu einzelnen Spielsituationen erleichtern den Einstieg.',['Konzentration','Strategie','Spaß','Wettbewerbe','Neue Kontakte'],'einem Schachturnier','Wie viele Runden gibt es?','Wer darf teilnehmen?','Wie lange dauert eine Partie?'],
 ['Tanzen','eine Choreografie lernen','im Tanzsaal','Tanzen verbindet Bewegung, Rhythmus und gemeinsames Üben.','Am Anfang sind viele Bewegungen ungewohnt.','Eine langsame Vorführung und kurze Übungsabschnitte helfen.',['Bewegung','Musik','Selbstbewusstsein','Freunde','Auftritte'],'einem Tanzkurs','Welche Tänze lernt ihr?','Wie lange dauert jede Stunde?','Muss man einen Partner mitbringen?'],
 ['Astronomie','den Nachthimmel beobachten','an der Sternwarte','Ich entdecke, dass viele scheinbar kleine Lichtpunkte ferne Welten sind.','Helle Straßenbeleuchtung erschwert die Beobachtung.','Eine Exkursion an einen dunklen Ort verbessert die Sicht.',['Planeten','Sterne','Technik','Weltraumforschung','Nachthimmel'],'einem Beobachtungsabend','Wann beginnt der Abend?','Braucht man ein eigenes Fernglas?','Was passiert bei schlechtem Wetter?'],
 ['Ehrenamt','bei einer Nachbarschaftsaktion helfen','im Gemeindezentrum','Die freiwillige Arbeit zeigt mir, wie kleine Beiträge zusammenwirken.','Manchmal sind die Aufgaben für neue Helfer nicht klar genug erklärt.','Eine kurze Einführung mit einem festen Ansprechpartner schafft Orientierung.',['Anderen helfen','Erfahrung sammeln','Gemeinschaft','Neue Kenntnisse','Freunde finden'],'einer Hilfsaktion','Wem möchtet ihr helfen?','Welche Aufgaben gibt es?','Wie lange dauert ein Einsatz?'],
 ['Film','eine Filmszene planen','im Medienraum','Ein Film verbindet Bilder, Sprache und einen durchdachten Ablauf.','Viele Projekte scheitern daran, dass zu viele Szenen geplant werden.','Eine kurze Geschichte mit wenigen Drehorten ist realistischer.',['Geschichten erzählen','Kreativität','Kameraarbeit','Schauspiel','Musik und Ton'],'einem Filmprojekt','Welches Thema hat der Film?','Welche Rollen sind noch frei?','Wann wird gedreht?'],
 ['Museen','eine Ausstellung besuchen','im Stadtmuseum','Originale Gegenstände machen Geschichte für mich anschaulich.','Nicht jede Ausstellung ist leicht verständlich.','Kurze Erläuterungen und Mitmachstationen erleichtern den Zugang.',['Geschichte','Kunst','Technik','Entdeckung','Kultur'],'einer neuen Ausstellung','Was ist das Thema?','Wie viel kostet der Eintritt?','Wer bietet eine Führung an?'],
 ['Schülerexperimente','den pH-Wert einer Flüssigkeit messen','im Fachraum','Ein Experiment macht überprüfbare Zusammenhänge verständlich.','Ungenaue Messungen führen leicht zu falschen Schlussfolgerungen.','Vergleichsmessungen unter gleichen Bedingungen sind wichtig.',['Eigene Beobachtung','Theorie verstehen','Teamarbeit','Technik','Neue Fragen'],'einer Experimentierwoche','Welche Versuche sind geplant?','Wie groß sind die Gruppen?','Wo findet die Abschlussvorführung statt?'],
 ['Medienkompetenz','eine Internetnachricht überprüfen','in unserer Bibliothek','Ich möchte Informationen sicher beurteilen können.','Im Alltag werden wichtige Meldungen oft ungeprüft weitergeleitet.','Ein einfacher Quellencheck vor dem Teilen kann Fehler vermeiden.',['Quellen prüfen','Datenschutz','Kreative Beiträge','Sichere Konten','Bewusste Medienzeit'],'einem Medienworkshop','Welche Themen behandelt ihr?','Braucht man ein eigenes Gerät?','Kann man sich online anmelden?'],
 ['Zeichnen','eine Straßenszene zeichnen','im Kunstraum','Beim Zeichnen entdecke ich Formen und Details, die mir sonst entgehen.','Manche Anfänger sind mit ihren ersten Bildern zu streng.','Kurze Übungen zu Perspektive und Proportionen zeigen schnelle Fortschritte.',['Beobachtung','Kreativität','Entspannung','Gestaltung','Austausch'],'einem Zeichenkurs','Welche Materialien werden verwendet?','Wie viele Stunden umfasst der Kurs?','Kann man eigene Motive wählen?'],
 ['Verkehr','einen sicheren Schulweg planen','am Rathaus','Ein gut geplanter Weg spart Zeit und macht mich unabhängiger.','Manche Wege sind zwar kurz, aber schlecht beleuchtet.','Eine gemeinsame Begehung und neue Hinweise helfen bei der Auswahl.',['Sicherheit','Zeit sparen','Umwelt','Unabhängigkeit','Kosten'],'einer Stadtteilbegehung','Welche Straßen werdet ihr ansehen?','Wann trefft ihr euch?','Wer beantwortet Fragen zur Sicherheit?'],
];
function email(n:number,isEge:boolean):Task{
 const t=wrap(themes,n),[topic,hobby,venue,motive,challenge,remedy]=t,pal=wrap(names,n+5);
 const prompt='Sie haben eine E-Mail von '+pal+' bekommen.\n\nHallo!\nWir sprechen in der Schule gerade über das Thema '+topic+'. Unsere Klasse möchte dazu etwas unternehmen. Was würdest du selbst gern ausprobieren? Wo kann man so etwas bei dir machen? Warum findest du das Thema interessant? Übrigens, ich habe dir noch gar nicht von '+t[7]+' erzählt.\nViele Grüße\n'+pal+
 (isEge?'\n\nAntworten Sie auf die drei Fragen und stellen Sie drei eigene Fragen zu '+t[7]+'. Напишите 100–140 слов.':'\n\nBeantworte die drei Fragen ausführlich. Напишите 100–120 слов.');
 const model=['Hallo '+pal+'!', 'Vielen Dank für deine E-Mail. Es freut mich, wieder von dir zu hören.','Deine Idee für die Schule finde ich wirklich interessant. Ich würde gern '+hobby+'. Dazu könnte ich mit einer Freundin '+venue+' etwas ausprobieren. '+motive,'Natürlich gibt es auch eine Schwierigkeit: '+challenge+' '+remedy,'Ich würde zuerst einen kleinen Schritt planen und danach überlegen, was gut geklappt hat. So könnte ich anderen das Ergebnis zeigen.', isEge?('Zu deinem Bericht habe ich noch drei Fragen. '+t.slice(8).join(' ')):'Schreib mir bitte, wie eure Aktion läuft. Ich würde mich freuen, bald von dir zu hören.', 'Viele Grüße','Alex'].join('\n\n');
 return open(isEge?37:35,'Письменная речь · электронное письмо',prompt,'Возможный ответ:\n'+model+'\n\nКритерии: решение коммуникативной задачи, логичная композиция и языковое оформление; обращение, благодарность, ответы на три вопроса'+(isEge?', три уместных прямых вопроса по дополнительной теме':'')+', корректное завершение. '+(isEge?'6 баллов: К1–К3 до 2 каждый. 100–140 слов; менее 90 — не оценивается. При 155 и более проверяют только первые 140.':'10 баллов: К1 содержание 3, К2 организация 2, К3 лексика/грамматика 3, К4 орфография/пунктуация 2. 100–120 слов; менее 90 — 0, при превышении 132 учитываются первые 120.')+' При 0 по коммуникативной задаче всё задание 0.',isEge?6:10);
}
function percents(n:number,alt=false):number[]{
 // All five values positive, strictly ordered and sum to 100. Variation
 // concerns actual invented statistics, not a decorative variant label.
 const a=42+(n+(alt?1:0))%3,b=26+(n+(alt?1:0))%2,c=15+(n*2+(alt?1:0))%3,d=10;return [a,b,c,d,100-a-b-c-d];
}
const esc=(x:string)=>x.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function diagram(title:string,labels:readonly string[],values:number[]){
 const colors=['#156b68','#447fbd','#a06d33','#8971b8','#65756a'];let angle=-Math.PI/2;
 const paths=values.map((p,i)=>{const a=angle;angle+=Math.PI*2*p/100;
   return '<path fill="'+colors[i]+'" stroke="#fff" stroke-width="2" d="M 100 104 L '+(100+76*Math.cos(a)).toFixed(2)+' '+(104+76*Math.sin(a)).toFixed(2)+' A 76 76 0 0 1 '+(100+76*Math.cos(angle)).toFixed(2)+' '+(104+76*Math.sin(angle)).toFixed(2)+' Z"/>';
 }).join('');
 const legend=labels.map((v,i)=>'<rect x="200" y="'+(35+i*31)+'" width="13" height="13" rx="3" fill="'+colors[i]+'"/><text x="220" y="'+(46+i*31)+'" font-size="12">'+esc(v)+' — '+values[i]+' %</text>').join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" width="550" height="214" viewBox="0 0 550 214" role="img"><title>'+esc(title)+'</title><rect width="550" height="214" rx="12" fill="#faf8f3"/>'+paths+'<g font-family="sans-serif" fill="#18332e">'+legend+'</g></svg>';
}
function essay(n:number):Task{
 const ta=wrap(themes,n),tb=wrap(themes,n+9),va=percents(n),vb=percents(n+9,true);
 function stimulus(t:Theme,v:number[],variant:string){
  return '38.'+variant+' Projekt: „'+t[0]+' bei Jugendlichen“. Die fiktive Umfrage stellte 100 Jugendlichen die Frage: „Welcher Aspekt ist Ihnen bei diesem Thema besonders wichtig?“ Pro Person wurde genau eine Antwort gezählt.\n'+t[6].map((x,i)=>x+' — '+v[i]+'%').join('\n');
 }
 function sample(t:Theme,v:number[]){
  const [topic,,,motive,challenge,remedy,options]=t;
  return 'Im Rahmen eines Schulprojekts beschäftige ich mich mit dem Thema '+topic+'. Mich interessiert dabei vor allem, welche unterschiedlichen Erwartungen Jugendliche mit diesem Thema verbinden. Zu diesem Zweck werte ich die Ergebnisse einer fiktiven Umfrage unter hundert Jugendlichen aus.\n\n'+
  'An erster Stelle steht die Antwort „'+options[0]+'“ mit '+v[0]+' Prozent. Den zweiten Platz belegt „'+options[1]+'“, wofür sich '+v[1]+' Prozent der Befragten entschieden haben. „'+options[2]+'“ wurde von '+v[2]+' Prozent genannt.\n\n'+
  'Zwischen den ersten beiden Antworten liegt ein Abstand von '+(v[0]!-v[1]!)+' Prozentpunkten. Die letzte Antwort „'+options[4]+'“ erreicht dagegen nur '+v[4]+' Prozent. Vielleicht ist der Aspekt „'+options[0]+'“ im Alltag vieler Jugendlicher besonders präsent. Allerdings zeigen die Zahlen allein nicht, aus welchen Gründen die einzelnen Personen so geantwortet haben.\n\n'+
  'Bei der Beschäftigung mit dem Thema kann auch eine praktische Schwierigkeit auftreten. '+challenge+' Als mögliche Lösung schlage ich Folgendes vor: '+remedy+' Damit hätten Interessierte eine Chance, sich schrittweise mit dem Thema vertraut zu machen, ohne gleich am ersten Versuch scheitern zu müssen.\n\n'+
  'Abschließend möchte ich meine eigene Einstellung darstellen. '+motive+' Deshalb halte ich es für sinnvoll, dass junge Menschen in der Schule zunächst eine praktische Möglichkeit kennenlernen und sich danach selbst entscheiden können, wie intensiv sie sich weiter damit beschäftigen möchten. Nicht jede Person muss dabei dieselben Ziele haben. Entscheidend ist für mich, dass man eine Möglichkeit hat, eigene Erfahrungen zu sammeln.';
 }
 const instructions='Wählen Sie nur eine Aufgabe (38.1 oder 38.2). Schreiben Sie 200–250 Wörter: Stellen Sie das Projekt vor, nennen Sie 2–3 Fakten, ziehen Sie 1–2 Vergleiche und erklären Sie diese, beschreiben Sie ein mögliches Problem und einen Lösungsweg, formulieren Sie abschließend Ihre begründete Meinung zum Thema. Die Angaben sind Trainingsdaten, keine echte Bevölkerungsumfrage.';
 const rub='Критерии: содержание (3), организация (3), лексика (3), грамматика (3), орфография и пунктуация (2), максимум 14. При нуле за коммуникативную задачу — 0 за весь ответ. 200–250 слов; меньше 180 — 0; при 276 и более учитываются первые 250. Проверяйте точность данных, разницу в процентных пунктах и аргументацию. Если более 30% ответа совпадает с опубликованными источниками, коммуникативная задача не засчитывается.';
 return {...open(38,'Письменная речь · данные таблицы или диаграммы',instructions+'\n\n'+stimulus(ta,va,'1')+'\n\n'+stimulus(tb,vb,'2'), 'Возможный ответ 38.1:\n'+sample(ta,va)+'\n\nКритерии: '+rub+'\n\nВозможный ответ 38.2:\n'+sample(tb,vb)+'\n\nКритерии: '+rub,14),illustrationSvg:diagram('Fiktive Umfrage 38.2: '+tb[0],tb[6],vb)};
}
function readAloud(n:number,isEge:boolean){
 const r=wrap(reports,n+3),[title,place,problem,action,obstacle,adjust,result,lesson]=r;
 const passage='Das Projekt „'+title+'“ entstand '+place+'. '+problem+' Viele Menschen aus der Umgebung wollten etwas verändern. '+action+' Beim ersten Versuch lief aber nicht alles nach Plan. '+obstacle+' Die Gruppe fragte die Betroffenen, wie sie die Situation erlebt hatten. '+adjust+' '+result+' Dieses Ergebnis wollten die Beteiligten auch anderen Menschen vorstellen. '+lesson+(isEge?' Allerdings lassen sich die Erfahrungen nicht ohne Weiteres auf jeden Ort übertragen. Wer ebenfalls ein Projekt durchführen möchte, sollte zuerst die Bedingungen vor Ort untersuchen. Es genügt nicht, die Arbeitsstunden zu zählen; wichtiger ist die Wirkung auf den Alltag der Menschen.':'');
 return open(isEge?39:36,'Устная часть №1 · чтение вслух','Lesen Sie den folgenden Text laut und verständlich vor. Vorbereitung: 1,5 Minuten; Lesezeit: bis zu '+(isEge?'1,5':'2')+' Minuten.\n\n'+passage,'Самопроверка: прочитан полный текст, естественные смысловые паузы и ударение, окончания и сочетания букв разборчивы. '+(isEge?'До 1 балла':'До 2 баллов')+' по фонетической стороне речи. Слушайте запись; распознавание слов не является объективной оценкой произношения.',isEge?1:2,true);
}
function questionsFor(n:number,isEge:boolean):{qs:string[],answers:string[]}{
 const t=wrap(themes,n),[topic,hobby,venue,motive,challenge,remedy]=t;
 const qs=['Was würdest du zum Thema '+topic+' gern selbst ausprobieren?','Wo kann man sich an deinem Wohnort mit diesem Thema beschäftigen?','Warum interessiert dich dieses Thema persönlich?','Welche Schwierigkeit könnte bei einer solchen Aktivität auftreten?','Was würdest du tun, um diese Schwierigkeit zu überwinden?','Welche Rolle spielen Freunde bei einer solchen Aktivität?'];
 const ans=['Ich würde gern '+hobby+'. Das wäre für mich eine interessante Erfahrung.','Bei uns kann man etwas '+venue+' ausprobieren. Dort gibt es Menschen, die einem den Anfang erklären können.',motive+' Auf diese Weise kann ich meine Freizeit sinnvoll nutzen.',challenge+' Das kann gerade für Anfänger schwierig sein.',remedy+' Ich würde mit den anderen Teilnehmern darüber sprechen.','Mit Freunden könnte ich meine Erfahrungen besprechen. Außerdem könnten wir uns gegenseitig helfen, wenn etwas nicht gleich klappt.'];
 return {qs:qs.slice(0,isEge?5:6),answers:ans.slice(0,isEge?5:6)};
}
function oralInterview(n:number,isEge:boolean):Task{
 const {qs,answers}=questionsFor(n,isEge);
 const i=isEge?41:37;
 const t=open(i,'Устная часть · интервью','Sie nehmen an einer Umfrage zum Thema „'+wrap(themes,n)[0]+'“ teil. Hören Sie die '+qs.length+' Fragen. Beantworten Sie jede Frage verständlich und vollständig. '+(isEge?'Antworten Sie jeweils mit zwei bis drei Sätzen; bis 40 Sekunden pro Antwort.':'Antworten Sie jeweils ausführlich; bis 40 Sekunden pro Antwort.'),'Возможные ответы:\n'+answers.map((a,j)=>(j+1)+'. '+a).join('\n')+'\n\nКритерии: '+qs.length+' отдельных речевых реакций, каждая до 1 балла. Ответ должен быть уместным, понятным и грамматически приемлемым. '+(isEge?'Один короткий ответ из одной фразы не соответствует требованию 2–3 фраз.':'Ответьте полным высказыванием, а не только отдельным словом.'),qs.length,true);
 return heard(t,qs.map((q,j)=>'Frage '+(j+1)+'. '+q).join('\n\n'));
}
function directQuestions(n:number):Task{
 const t=wrap(themes,n);
 const options:[string,string][]=[
  ['Beginn','Wann beginnt die Veranstaltung?'],['Veranstaltungsort','Wo findet die Veranstaltung statt?'],
  ['Teilnahmegebühr','Wie hoch ist die Teilnahmegebühr?'],['Anmeldung','Wie kann man sich anmelden?'],
  ['Dauer','Wie lange dauert die Veranstaltung?'],['Mindestalter','Wie alt muss man mindestens sein?'],
  ['Ausrüstung','Welche Ausrüstung soll man mitbringen?'],['Teilnehmerzahl','Wie viele Personen können teilnehmen?'],
  ['Verkehrsanbindung','Wie erreicht man den Veranstaltungsort?'],['Leitung','Wer leitet die Veranstaltung?'],
 ];
 const selected=Array.from({length:4},(_,i)=>wrap(options,n*3+i));
 return open(40,'Устная часть №2 · прямые вопросы','Anzeige: „Workshop zum Thema '+t[0]+'. Gemeinsam kann man hier '+t[1]+'. Alle Interessierten sind willkommen. Die genauen Einzelheiten erfahren Sie auf Anfrage.“ Stellen Sie vier direkte Fragen, je eine zu jedem Punkt:\n'+list(selected.map(x=>x[0]))+'\nПодготовка 1,5 мин.; до 20 секунд на каждый вопрос.','Возможные прямые вопросы:\n'+list(selected.map(x=>x[1]))+'\n\nПо 1 баллу за грамматически корректный прямой вопрос, запрашивающий ровно указанную информацию. В косвенной просьбе или утверждении нет требуемой вопросительной формы.',4,true);
}
function ogeMonologue(n:number):Task{
 const t=wrap(themes,n),[topic,hobby,venue,motive,challenge,remedy]=t;
 const model=['Ich möchte heute über '+topic+' sprechen.','Viele Jugendliche möchten in ihrer Freizeit etwas Neues lernen.','Ich würde zum Beispiel gern '+hobby+'.','Bei uns kann man das '+venue+' ausprobieren.',motive,'Natürlich gelingt nicht alles sofort.',challenge,remedy,'Meiner Meinung nach sollten junge Menschen die Möglichkeit haben, zunächst mit anderen zusammen zu üben.','So könnten alle herausfinden, ob sie das Thema wirklich interessiert.','Damit bin ich am Ende meines kleinen Vortrags.'];
 return open(38,'Устная часть №3 · монолог','Halten Sie einen zusammenhängenden Vortrag zum Thema '+topic+'. Sprechen Sie darüber, (1) was Jugendliche zu diesem Thema tun können, (2) welche Möglichkeiten es in Ihrem Wohnort gibt, (3) welche Schwierigkeit auftreten kann und was dagegen hilft, (4) wie Sie selbst zu diesem Thema stehen. 10–12 Sätze, Vorbereitung 1,5 Minuten, Sprechzeit bis 2 Minuten.','Возможный ответ:\n'+model.join(' ')+'\n\nКритерии: до 7 баллов: решение коммуникативной задачи (3), организация (2), языковое оформление (2). Раскрыты четыре аспекта, связные вступление и заключение, логика, диапазон и точность лексики/грамматики. При 0 за содержание — всё задание 0.',7,true);
}
function pictogram(kind:number,x:number,y:number,color:string){
 const shapes=[
  '<rect x="-32" y="-19" width="25" height="38" rx="2"/><rect x="0" y="-19" width="25" height="38" rx="2"/><path d="M-5-17V20"/>',
  '<circle cx="0" cy="0" r="20"/><path d="M-20 0H20M0-20V20M-14-14L14 14"/>',
  '<path d="M-28 1H28L20 21H-20Z"/><path d="M5-7q-8-10 0-19M-10-7q-8-10 0-19"/>',
  '<path d="M0 22V-22M0-4Q-34-4-25-24Q0-25 0-4M0 4Q30 2 25-18Q0-22 0 4"/>',
  '<path d="M0 16V-24L27-18V7M-10 16a10 7 0 1 0 20 0a10 7 0 0 0-20 0M17 7a10 7 0 1 0 20 0a10 7 0 0 0-20 0"/>',
  '<rect x="-25" y="-19" width="50" height="38" rx="5"/><path d="M-12-19V-24H12V-19M0-19V19"/>',
  '<rect x="-28" y="-17" width="56" height="34" rx="5"/><circle cx="0" cy="0" r="11"/><path d="M-15-17V-22H1V-17"/>',
  '<path d="M-29-15H15V8H-8L-20 19V8H-29ZM4 13H29V-6H22M16-15V-24"/>',
  '<path d="M-28-20Q0-12 28-20V4Q20 27 0 23Q-20 27-28 4Z"/><path d="M-17-1q6-5 12 0M5-1q6-5 12 0M-10 10q10 10 20 0"/>',
  '<rect x="-27" y="-18" width="54" height="34" rx="4"/><path d="M-12-7L-19 0L-12 7M12-7L19 0L12 7M4-10L-4 10M-35 22H35"/>',
  '<path d="M-27 4H27L18 24H-18Z M0 4V-24 M0-12Q-28-8-24-26Q0-29 0-12M0-1Q24-4 23-19Q0-22 0-1"/>',
  '<circle cx="-24" cy="12" r="13"/><circle cx="24" cy="12" r="13"/><path d="M-24 12L-7-13L8 12H-24M-7-13H15L24 12M-15-13H1M15-13L10-21"/>',
  '<path d="M-28-4Q-14-30 6-8Q18-14 28-4L7 9L-4 22L-7 9Z"/><circle cx="10" cy="-4" r="2"/>',
  '<rect x="-26" y="-20" width="52" height="40" rx="2"/><path d="M-18-11H18M-18-2H18M-18 7H-5M4 7H18M-18 15H18"/>',
  '<path d="M-25 17L10-18L23-5L-12 30Z M-1-7L-20-26L-28-18L-9 0"/>',
  '<path d="M-24 21H24M-19 21L-15 7H15L19 21M-12 7V-12H12V7M-5-12V-24H5V-12"/>',
  '<circle cx="-5" cy="-18" r="7"/><path d="M-5-11L-12 7L-25 18M-12 7L12 21M-5-11L22-20M-5-11L-25-2"/>',
  '<path d="M-20-15L20 3L15 14L-25-4ZM0 6L-19 26M0 6L19 26"/><circle cx="28" cy="-22" r="3"/>',
  '<path d="M-25 11L-9-6L0 3L9-6L25 11L0 28Z"/><path d="M-19 3L-29-7M19 3L29-7"/>',
  '<rect x="-27" y="-12" width="54" height="33" rx="2"/><path d="M-27-12L23-25L27-13M-18-15L-6-20M7-20L15-24"/>',
  '<path d="M-29-8L0-27L29-8ZM-22-5V18M-7-5V18M7-5V18M22-5V18M-29 20H29"/>',
  '<path d="M-11-25H11M-7-25V-9L-24 20H24L7-9V-25M-12 8H12"/><circle cx="5" cy="14" r="2"/>',
  '<rect x="-23" y="-24" width="46" height="48" rx="4"/><circle cx="-5" cy="-7" r="10"/><path d="M2 0L15 13M-12 18H15"/>',
  '<path d="M-25 17L14-22L24-12L-15 27L-25 27Z M8-16L18-6"/><path d="M-28-17H-3M-28-8H-15"/>',
  '<path d="M-23 23L-6-23H6L23 23M0-23V-14M0-4V5M0 14V23"/><circle cx="25" cy="-15" r="7"/>',
 ];
 return '<g transform="translate('+x+' '+y+')" stroke="'+color+'" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round" fill="none">'+wrap(shapes,kind)+'</g>';
}
function graphic(n:number,topic:string){
 const color='#176c67',accent=wrap(['#446b9a','#9a643c','#577d48','#7b5ca4','#9d5267'],n);
 const person=(x:number,y:number,shirt:string)=>'<circle cx="'+x+'" cy="'+(y-30)+'" r="9" fill="#e1af86"/><path d="M'+(x-12)+' '+(y+5)+'q0 -27 12 -27q12 0 12 27Z" fill="'+shirt+'"/>';
 return '<svg xmlns="http://www.w3.org/2000/svg" role="img" width="550" height="190" viewBox="0 0 550 190"><title>'+esc(topic)+': A lernt allein, B arbeitet in einer Gruppe</title><rect width="267" height="185" rx="12" fill="#e8f2f0"/><rect x="280" width="270" height="185" rx="12" fill="#f3eee1"/><g font-family="sans-serif" font-size="14" fill="#19312f"><text x="15" y="23">A · Allein mit Anleitung</text><text x="293" y="23">B · Übung in einer Gruppe</text></g><rect x="56" y="106" width="112" height="9" rx="3" fill="#48655c"/>'+person(70,98,color)+'<rect x="104" y="55" width="50" height="42" rx="4" fill="#fff"/>'+pictogram(n,129,75,color)+'<path d="M96 115L90 158M159 115L165 158" stroke="#48655c" stroke-width="4"/><ellipse cx="415" cy="118" rx="76" ry="25" fill="#d2bca2"/>'+person(346,99,accent)+person(415,91,color)+person(482,99,'#506b8b')+pictogram(n,415,118,accent)+'<rect x="398" y="132" width="35" height="5" rx="1" fill="#fff"/><path d="M362 139L358 164M465 139L470 164" stroke="#7e6a51" stroke-width="4"/><text x="16" y="173" font-size="11" font-family="sans-serif" fill="#19312f">'+esc(topic)+'</text><text x="295" y="173" font-size="11" font-family="sans-serif" fill="#19312f">'+esc(topic)+'</text></svg>';
}
function egeMessage(n:number):Task{
 const t=wrap(themes,n),[topic,hobby,venue,motive]=t;
 const model=['Hallo, ich habe für unser Projekt über '+topic+' zwei Illustrationen ausgesucht.','Auf Bild A arbeitet ein Jugendlicher allein an einem Tisch und orientiert sich an einer Anleitung.','Bild B zeigt mehrere Teilnehmer, die eine praktische Aufgabe gemeinsam bearbeiten.','Ich habe die Bilder ausgewählt, weil beide Wege beim Erlernen neuer Dinge möglich sind.','Der wichtigste Unterschied besteht darin, ob man allein oder in einer Gruppe übt.','Beim selbstständigen Lernen kann man die Zeit frei einteilen.','Allerdings merkt man manche eigenen Fehler erst spät, weil niemand sofort eine Rückmeldung gibt.','In der Gruppe kann man direkt Fragen stellen und andere Lösungswege kennenlernen.','Andererseits müssen sich die Teilnehmer auf einen gemeinsamen Termin einigen.','Für unser Thema würde ich gern '+hobby+'.','Deshalb würde ich am Anfang lieber mit anderen '+venue+' üben.',motive,'Später könnte ich die gelernten Schritte allein wiederholen.','Sag mir bitte, welche Illustration du für unsere Projektarbeit zuerst verwenden möchtest.'];
 return {...open(42,'Устная часть №4 · сообщение по двум иллюстрациям','Sie arbeiten zusammen an einem Projekt zum Thema „'+topic+'“. Sehen Sie sich die beiden eigens erstellten Zeichnungen an (keine Prüfungsfotos). A: Eine Person übt allein mit Anleitung; B: Mehrere Personen bearbeiten eine praktische Aufgabe am Tisch. Hinterlassen Sie Ihrem Projektpartner eine Sprachnachricht: Beschreiben Sie die Bilder und begründen Sie die Auswahl, nennen Sie wesentliche Unterschiede, je einen Vorteil und Nachteil der beiden Lernformen und Ihre eigene begründete Wahl. 12–15 Sätze; Vorbereitung 2,5 Minuten, Sprechzeit bis 3 Minuten.','Возможный ответ:\n'+model.join(' ')+'\n\nКритерии: максимум 10 (содержание 4, организация 3, язык 3). Обе иллюстрации описаны и сопоставлены, приведены преимущества и недостатки каждого варианта, выражено и обосновано мнение. 12–15 фраз; 7 и менее — 0. При 0 за коммуникативную задачу — 0 за всё задание.',10,true),illustrationSvg:graphic(n,topic)};
}
function oral(n:number,e:Exam):Task[]{
 return e==='ege'?[readAloud(n,true),directQuestions(n),oralInterview(n,true),egeMessage(n)]:[readAloud(n,false),oralInterview(n,false),ogeMonologue(n)];
}
export function buildGermanExam(e:Exam,subjectId:string,n:number):FullExamTaskSeed[]{
 if(subjectId!=='german')throw new Error('Unsupported German exam subject: '+subjectId);
 if((e!=='ege'&&e!=='oge')||!Number.isInteger(n)||n<1||n>25)throw new RangeError('Expected German exam variant 1..25');
 return e==='ege'?[...egeListening(n),...egeReading(n),...grammarAndLex(e,n),email(n,true),essay(n),...oral(n,'ege')]:
   [...ogeListening(n),...ogeReading(n),...grammarAndLex(e,n),email(n,false),...oral(n,'oge')];
}
