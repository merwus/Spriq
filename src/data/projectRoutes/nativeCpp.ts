import {makeNativePlan,type NativeSpec,type NativeRenderer,type NativeFixture} from './nativeRouteBuilder';
const render:NativeRenderer=(s,k,ok)=>{
 const body=(yes:string,no:string)=>ok?yes:no;
 const chunks=[`#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include <map>
#include <set>
#include <optional>
#include <algorithm>
#include <memory>
#include <utility>
#include <cstdint>
#include <cstdlib>
#include <stdexcept>
const std::string example=${JSON.stringify(s.cases[0].input)};
std::string trim(const std::string&s){${body(`auto begin=s.find_first_not_of(" \\t\\r\\n");if(begin==std::string::npos)return "";auto end=s.find_last_not_of(" \\t\\r\\n");return s.substr(begin,end-begin+1);`,`// TODO: trim leading/trailing whitespace.
return s;`)}}
std::pair<std::string,std::vector<std::string>> load(){${body(`std::ostringstream buf;buf<<std::cin.rdbuf();auto text=trim(buf.str());if(text.empty())text=example;std::istringstream input(text);std::vector<std::string> lines;std::string line;while(std::getline(input,line)){line=trim(line);if(!line.empty())lines.push_back(line);}if(lines.empty())throw std::runtime_error("missing parameter");auto param=lines.front();lines.erase(lines.begin());return {param,std::move(lines)};`,`// TODO: read stdin, use example only if empty, separate header.
return {"TODO",{}};`)}}
`];
 if(k>=2)chunks.push(`struct Row{std::string id,key;std::int64_t a,b;};
constexpr std::int64_t MAX_FIELD=1000000;
std::optional<std::int64_t> number(const std::string&s){${body(`try{std::size_t n=0;auto v=std::stoll(s,&n);if(n==s.size()&&v>=-MAX_FIELD&&v<=MAX_FIELD)return v;}catch(const std::exception&){}return std::nullopt;`,`// TODO: convert safely and enforce field bounds.
return std::nullopt;`)}}
std::pair<std::vector<Row>,int> parse(const std::vector<std::string>&lines){${body(`std::vector<Row>rows;int bad=0;for(const auto&line:lines){std::vector<std::string>p;std::size_t from=0,pos=0;while((pos=line.find('|',from))!=std::string::npos){p.push_back(trim(line.substr(from,pos-from)));from=pos+1;}p.push_back(trim(line.substr(from)));if(p.size()!=4||p[0].empty()||p[1].empty()){bad++;continue;}auto a=number(p[2]),b=number(p[3]);if(!a||!b){bad++;continue;}rows.push_back(Row{p[0],p[1],*a,*b});}return {std::move(rows),bad};`,`// TODO: typed rows and invalid count.
return {{},static_cast<int>(lines.size())};`)}}
`);
 if(k>=3)chunks.push(`std::int64_t paramInt(const std::string&p){${body(`auto n=number(p);return n&&*n>=0?*n:0;`,`// TODO: parse header parameter.
return 0;`)}}
bool eligibleDomain(const Row&r,const std::string&param){${body(s.eligibleCode,`// TODO: domain constraints.
return false;`)}}
struct Filtered{std::vector<Row> rows;int duplicates=0,rejected=0;};
Filtered filterRows(const std::vector<Row>&rows,const std::string&param){${body(`Filtered f;std::set<std::string>seen;for(const auto&r:rows){if(!eligibleDomain(r,param)){++f.rejected;continue;}if(!seen.insert(r.id).second){++f.duplicates;continue;}f.rows.push_back(r);}return f;`,`// TODO: check domain then keep first unique valid ID.
Filtered f;f.rejected=static_cast<int>(rows.size());return f;`)}}
`);
 if(k>=4)chunks.push(`struct Stat{std::int64_t a=0,b=0,c=0;};
struct Report{std::int64_t accepted=0,rejected=0,total=0;std::map<std::string,Stat>groups;};
Report analyze(const std::vector<Row>&rows,const std::string&param){Report rep;${body(s.analyzeCode,`// TODO: implement domain processing and update report state.`)}
return rep;}
`);
 if(k>=5)chunks.push(`std::vector<std::string> groupLines(const Report&rep){${body(`std::vector<std::string>out;std::vector<std::string>keys;for(const auto&entry:rep.groups)keys.push_back(entry.first);std::sort(keys.begin(),keys.end(),[](const auto&a,const auto&b){return a<b;});for(const auto&key:keys){const auto&v=rep.groups.at(key);out.push_back("GROUP "+key+" "+std::to_string(v.a)+" "+std::to_string(v.b)+" "+std::to_string(v.c));}return out;`,`// TODO: lexicographic group lines.
return {};`)}}
`);
 if(k>=6)chunks.push(`std::vector<std::string> decide(const Report&rep,const std::string&param){std::vector<std::string>out;${body(s.decideCode,`// TODO: choose decisions from report.`)}
return out;}
`);
 if(k>=7)chunks.push(`struct Analyzer{virtual ~Analyzer()=default;virtual Report run(const std::vector<Row>&,const std::string&)=0;};
struct Engine:Analyzer{Report run(const std::vector<Row>&rows,const std::string&p)override{${body('return analyze(rows,p);',`// TODO: use the real domain analyzer.
return {};`)}}};
Report runAnalysis(const std::vector<Row>&rows,const std::string&p){${body(`std::unique_ptr<Analyzer> engine=std::make_unique<Engine>();auto result=engine->run(rows,p);return result;`,`// TODO: own analyzer through RAII and call it.
return {};`)}}
template<class T>bool sameCount(T a,T b){${body('return a==b;',`// TODO: compare typed counts.
return false;`)}}
std::string audit(const Report&rep,std::size_t count){${body(`return sameCount(rep.accepted+rep.rejected,static_cast<std::int64_t>(count))?"ok":"mismatch";`,`// TODO: verify all unique eligible records handled.
return "TODO";`)}}
`);
 let main=`int main(){try{auto[p,lines]=load();std::cout<<"PARAM "<<p<<"\\nROWS "<<lines.size()<<"\\n";`;
 if(k>=2)main+=`auto[rows,bad]=parse(lines);std::cout<<"VALID "<<rows.size()<<" INVALID "<<bad<<"\\n";`;
 if(k>=3)main+=`auto f=filterRows(rows,p);std::cout<<"ELIGIBLE "<<f.rows.size()<<" DUPLICATES "<<f.duplicates<<" REJECTED "<<f.rejected<<"\\n";`;
 if(k>=4)main+=`auto rep=${k>=7?'runAnalysis':'analyze'}(f.rows,p);std::cout<<"RESULT "<<rep.accepted<<" "<<rep.rejected<<" "<<rep.total<<"\\n";`;
 if(k>=5)main+=`for(const auto&line:groupLines(rep)){std::cout<<line<<"\\n";}`;
 if(k>=6)main+=`auto ds=decide(rep,p);std::cout<<"DECISIONS "<<ds.size()<<"\\n";for(const auto&d:ds){std::cout<<"DECISION "<<d<<"\\n";}`;
 if(k>=7)main+=`std::cout<<"AUDIT "<<audit(rep,f.rows.size())<<"\\n";`;
 return chunks.join('\n')+main+'}catch(const std::exception&e){std::cerr<<e.what()<<"\\n";return 1;}return 0;}\n';
};
function fixture(name:string,input:string,param:string,rows:number,valid:number,invalid:number,eligible:number,duplicates:number,rejected:number,result:NativeFixture['result'],groups:NativeFixture['groups'],decisions:string[]):NativeFixture{return{name,input,param,rows,valid,invalid,eligible,duplicates,rejected,result,groups,decisions};}
const specs:NativeSpec[]=[
 {projectId:'cpp_hft_leaderboard',title:'Таблица лидеров с накопительным рейтингом',summary:'Детерминированное игровое ядро: рейтинговые события, очки и штрафы, сортировка лидеров. Без настоящего HFT или обмена активами.',format:'Количество лидеров Top N; затем match_id|player|points|penalty.',validation:'Очки и штрафы неотрицательны.',rule:'Для каждого уникального матча обновите рейтинг points−penalty; храните число матчей и сумму штрафов. total — общая сумма рейтинга.',metrics:'GROUP игрок рейтинг матчей штрафов.',decision:'Top N по убыванию рейтинга, при равенстве по ID игрока.',outcome:'Рабочая таблица лидеров, устойчивая к повторам и ничьим.',extensions:['ELO, конкурентный индекс, специализированная память и профилирование; не биржа.'],eligibleCode:'return r.a>=0&&r.b>=0;',analyzeCode:'for(const auto&r:rows){auto&v=rep.groups[r.key];auto delta=r.a-r.b;v.a+=delta;v.b++;v.c+=r.b;rep.accepted++;rep.total+=delta;}',decideCode:'std::vector<std::pair<std::string,std::int64_t>>rank;for(const auto&[key,v]:rep.groups)rank.emplace_back(key,v.a);std::sort(rank.begin(),rank.end(),[](const auto&x,const auto&y){return x.second!=y.second?x.second>y.second:x.first<y.first;});auto n=paramInt(param);for(std::size_t i=0;i<rank.size()&&i<static_cast<std::size_t>(n);++i)out.push_back(rank[i].first);',cases:[fixture('Рейтинг нескольких игроков','2\nm1|alice|10|2\nm2|bob|7|0\nm3|alice|4|1\nm4|charlie|9|0','2',4,4,0,4,0,0,[4,0,27],[['alice',11,2,3],['bob',7,1,0],['charlie',9,1,0]],['alice','charlie']),fixture('Ничья','1\nx|b|4|1\ny|a|5|2','1',2,2,0,2,0,0,[2,0,6],[['a',3,1,2],['b',3,1,1]],['a'])]},
 {projectId:'cpp_opengl_engine',title:'2D-ядро сцены: видимость и границы',summary:'Офлайн-модель слоя сцены, отсекающая объекты за границами квадратного viewport. OpenGL и графический рендерер остаются расширениями.',format:'Полуразмер viewport L; затем object_id|layer|x|y (целочисленные координаты).',validation:'Координаты -10000..10000.',rule:'Видим объект, если abs(x)≤L и abs(y)≤L; группируйте по слоям число объектов, видимых и сумму манхэттенских расстояний до центра. total — видимые объекты.',metrics:'GROUP слой объектов видимых сумма_расстояний.',decision:'Слои, содержащие видимые объекты.',outcome:'Проверяемая геометрическая логика отсечения сцены.',extensions:['OpenGL/GLFW, шейдеры, 3D-камера, матрицы трансформации, тесты GTest.'],eligibleCode:'return r.a>=-10000&&r.a<=10000&&r.b>=-10000&&r.b<=10000;',analyzeCode:'auto limit=paramInt(param);for(const auto&r:rows){auto&v=rep.groups[r.key];++v.a;v.c+=std::llabs(r.a)+std::llabs(r.b);if(std::llabs(r.a)<=limit&&std::llabs(r.b)<=limit){++v.b;++rep.total;}++rep.accepted;}',decideCode:'for(const auto&[key,v]:rep.groups)if(v.b>0)out.push_back(key);',cases:[fixture('Viewport и край','5\no1|foreground|1|2\no2|foreground|6|0\no3|background|-5|5','5',3,3,0,3,0,0,[3,0,2],[['background',1,1,10],['foreground',2,1,9]],['background','foreground']),fixture('Уменьшение viewport','2\nx|layer1|3|0\ny|layer2|0|0','2',2,2,0,2,0,0,[2,0,1],[['layer1',1,0,3],['layer2',1,1,0]],['layer2'])]},
 {projectId:'cpp_asio_server',title:'Модель приёмника последовательной телеметрии',summary:'Обрабатывает предварительно декодированные пакеты, отбрасывает запоздалые/повторные sequence и отмечает превышения. Не открывает TCP-порт.',format:'Порог значения; затем packet_id|device|sequence|value.',validation:'sequence > 0, value неотрицательное.',rule:'Принимайте пакет устройства только если его sequence строго больше предыдущего принятого. Считайте последний sequence, принятые пакеты и превышения порога value≥limit. total — сумма принятых значений.',metrics:'GROUP устройство последний_sequence принято пакетов_с_превышением.',decision:'Устройства с превышениями.',outcome:'Детерминированная обработка порядка пакетов.',extensions:['Boost.Asio, TCP framing, async session, timeouts, framing errors и реальные нагрузочные тесты.'],eligibleCode:'return r.a>0&&r.b>=0;',analyzeCode:'auto limit=paramInt(param);for(const auto&r:rows){auto&v=rep.groups[r.key];if(r.a<=v.a){++rep.rejected;continue;}v.a=r.a;++v.b;if(r.b>=limit)++v.c;++rep.accepted;rep.total+=r.b;}',decideCode:'for(const auto&[key,v]:rep.groups)if(v.c>0)out.push_back(key);',cases:[fixture('Пакет вне порядка','100\nd1|dev1|1|50\nd2|dev1|2|120\nd3|dev1|2|80\nd4|dev2|1|100','100',4,4,0,4,0,0,[3,1,270],[['dev1',2,2,1],['dev2',1,1,1]],['dev1','dev2']),fixture('Без ложных алертов','10\na|x|1|5\nb|x|3|9\nc|x|2|30','10',3,3,0,3,0,0,[2,1,14],[['x',3,2,0]],[])]},
 {projectId:'cpp_cmake_bench',title:'Сравнение алгоритмов поиска по числу сравнений',summary:'Измеряет точное количество сравнений линейного и бинарного поиска на одном отсортированном массиве. Не выдаёт счётчики за скорость или реальные бенчмарки.',format:'Неотрицательная цель поиска; затем row_id|dataset|value|multiplicity.',validation:'Множитель 1..100, диапазон значений от 0 до 1 000 000.',rule:'Сформируйте векторы для групп, повторите value multiplicity раз, отсортируйте; выполните линейный поиск до первого совпадения и обычный бинарный с mid=lo+(hi-lo)/2 (включая последнее сравнение). total — число элементов.',metrics:'GROUP набор длина сравнений_линейного сравнений_бинарного.',decision:'Наборы, где бинарный поиск потребовал строго меньше сравнений.',outcome:'Воспроизводимое сравнение алгоритмов, включая отсутствующую цель.',extensions:['CMake, GoogleTest, реальные benchmark с warmup, cache/memory profile и статистикой.'],eligibleCode:'return r.a>=0&&r.b>=1&&r.b<=100;',analyzeCode:'auto target=paramInt(param);std::map<std::string,std::vector<std::int64_t>>data;for(const auto&r:rows){auto&v=data[r.key];for(int i=0;i<r.b;++i)v.push_back(r.a);++rep.accepted;rep.total+=r.b;}for(auto&[key,v]:data){std::sort(v.begin(),v.end());Stat st;st.a=static_cast<std::int64_t>(v.size());for(auto n:v){++st.b;if(n==target)break;}std::int64_t lo=0,hi=st.a-1;while(lo<=hi){auto mid=lo+(hi-lo)/2;++st.c;if(v[static_cast<std::size_t>(mid)]==target)break;if(v[static_cast<std::size_t>(mid)]<target)lo=mid+1;else hi=mid-1;}rep.groups[key]=st;}',decideCode:'for(const auto&[key,v]:rep.groups)if(v.c<v.b)out.push_back(key);',cases:[fixture('Успешный поиск','7\na|x|1|1\nb|x|3|1\nc|x|7|1\nd|x|9|1\ne|y|7|1\nf|y|8|1','7',6,6,0,6,0,0,[6,0,6],[['x',4,3,2],['y',2,1,1]],['x']),fixture('Отсутствующая цель и повторы','5\na|x|1|1\nb|x|2|1\nc|x|3|1\nd|x|4|1\ne|y|5|2','5',5,5,0,5,0,0,[5,0,6],[['x',4,4,3],['y',2,1,1]],['x'])]},
 {projectId:'cpp_physics_gtest',title:'Детерминированная симуляция частиц в одном измерении',summary:'Целочисленная учебная модель движения и отражения от стен [0,10], без внешней физической библиотеки или 2D-рендера.',format:'Число шагов (до 1000); затем particle_id|group|initial_position|velocity.',validation:'Начальная позиция 0..10, скорость -10..10.',rule:'Для каждого шага x+=v; если x>10, x=20−x и v=−v; если x<0, x=−x и v=−v. Равенство границе само по себе не отражает скорость. Считайте финальные позиции и число отражений; total — сумма позиций.',metrics:'GROUP группа частиц сумма_финальных_позиций отражений.',decision:'Группы с хотя бы одним отражением.',outcome:'Рабочая фиксированная целочисленная модель для воспроизводимых тестов.',extensions:['2D-векторы, коллизии частиц, интеграторы, GTest и визуализация OpenGL.'],eligibleCode:'return r.a>=0&&r.a<=10&&r.b>=-10&&r.b<=10;',analyzeCode:'auto steps=std::min<std::int64_t>(1000,paramInt(param));for(const auto&r:rows){auto x=r.a,v=r.b;std::int64_t bounces=0;for(std::int64_t i=0;i<steps;++i){x+=v;if(x>10){x=20-x;v=-v;++bounces;}else if(x<0){x=-x;v=-v;++bounces;}}auto&g=rep.groups[r.key];++g.a;g.b+=x;g.c+=bounces;++rep.accepted;rep.total+=x;}',decideCode:'for(const auto&[key,v]:rep.groups)if(v.c>0)out.push_back(key);',cases:[fixture('Отражения от обеих стен','2\np1|g1|9|3\np2|g1|1|-2\np3|g2|4|1','2',3,3,0,3,0,0,[3,0,14],[['g1',2,8,2],['g2',1,6,0]],['g1']),fixture('Неподвижная частица','1\na|g|5|0\nb|g|0|-3','1',2,2,0,2,0,0,[2,0,8],[['g',2,8,1]],['g'])]},
];
export const CPP_PROJECT_ROUTES=specs.map(s=>makeNativePlan('cpp',s,render));