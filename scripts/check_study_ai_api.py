"""Opt-in real local educational API check with short synthetic inputs, no user data."""
from __future__ import annotations
import argparse,json,time,urllib.request,urllib.parse

SOURCE='Python хранит упорядоченные элементы в списках. Списки изменяемы. Метод append добавляет элемент в конец списка.'
DEFENSE='Цель работы — измерение температуры воды. Термометр измерял температуру каждые 5 минут. Через 20 минут вода нагрелась до 60 градусов.'
VACANCY='Для анализа данных применяют Python и SQL. Отчёты формируются в Excel.'
CASES=[
 ('notes','/api/notes/generate',{'title':'Списки','rawText':SOURCE,'style':'qa'}),
 ('defense','/api/defense/generate',{'documentName':'Лабораторная работа','text':DEFENSE,'strictness':'strict','maxQuestions':3}),
 ('interview','/api/interview/analyze',{'title':'Аналитик','description':VACANCY}),
 ('goal mentor','/api/code/pet-chat',{'lang':'python','currentTitle':'Учёт покупок','spec':{'problem':'Сохранять покупки и вычислять итог','interfaceType':'CLI'},'userMessage':'Какой следующий этап полезен?'}),
 ('code mentor','/api/code/mentor',{'lang':'python','topicTitle':'Списки','taskPrompt':'Посчитать сумму элементов списка.','userCode':'values = [1, 2, 3]','question':'Как проверить пустой список?'}),
 ('extra task','/api/code/generate',{'lang':'python','topicTitle':'Списки','level':'Базовый'}),
]

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--base',default='http://127.0.0.1:8000');args=p.parse_args()
 base=args.base.rstrip('/');u=urllib.parse.urlsplit(base)
 if u.scheme not in ('http','https') or u.hostname not in ('127.0.0.1','localhost','::1') or u.path or u.username: p.error('Only use a local Spriq server.')
 actual=0
 for label,route,body in CASES:
  req=urllib.request.Request(base+route,data=json.dumps(body,ensure_ascii=False).encode(),headers={'Content-Type':'application/json','Origin':f'{u.scheme}://{u.netloc}'})
  started=time.perf_counter()
  with urllib.request.urlopen(req,timeout=110) as response: data=json.load(response)
  live=data.get('engine')=='local-ai' or data.get('aiEngine')=='local-ai';actual+=int(live)
  if label=='notes':
   assert data.get('markdown') and isinstance(data.get('cards'),list)
   if live: assert all(card['back'] in SOURCE for card in data['cards'])
  if label=='defense':
   assert isinstance(data.get('questions'),list)
   if live: assert all(q['referenceAnswer'] in DEFENSE for q in data.get('aiQuestions',[]))
  if label=='interview':
   assert isinstance(data.get('skills'),list) and 'seniority' in data
   if live: assert all(s.lower() in VACANCY.lower() for s in data.get('aiSkills',[]))
  if label in ('goal mentor','code mentor'):
   assert isinstance(data.get('reply'),str); assert bool(data['reply']) == live
  if label=='extra task':assert data.get('verification')=='manual'
  print(json.dumps({'module':label,'actualModel':live,'engine':data.get('aiEngine',data.get('engine')),'model':data.get('aiModel',data.get('model')),'seconds':round(time.perf_counter()-started,2)},ensure_ascii=False),flush=True)
 assert actual>0,'No actual local generation succeeded. Verify installation and model availability.'
 print(f'{actual}/{len(CASES)} routes used verified actual local model output; other routes used explicit deterministic fallback.',flush=True)

if __name__=='__main__':main()
