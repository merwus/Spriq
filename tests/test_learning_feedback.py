"""Integration with real session validation, opt-in and publication revisions in temporary SQLite."""
import json
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
from fastapi import FastAPI
from fastapi.testclient import TestClient
import auth_db
import courses_db
import learning_feedback as lf

BASE='/api/learning-feedback'
SAMPLE={"title":"Проект","workKey":"exam:test:2","answer":"Решение v1","prompt":"Условие задачи","rubric":["Идея","Проверка"]}
def fixture():
    return {"id":"feedback_fixture","title":"Практика","description":"Содержательное упражнение для проверки.",
            "category":"Другое","level":"Базовый","modules":[{"id":"mod","title":"Упражнения","steps":[
                {"id":"q","type":"quiz","title":"Проверяемый шаг","body":"Чему равно 2+2?","options":["3","4"],"correctIndex":1},
                {"id":"a","type":"assignment","title":"Решение","body":"Представьте свой отчёт.","rubric":["Указан вывод."],"sampleAnswer":"В отчёте есть вывод и объяснение."}]}]}

class FeedbackAPI(unittest.TestCase):
    def setUp(self):
        stack=ExitStack();self.addCleanup(stack.close)
        root=Path(stack.enter_context(tempfile.TemporaryDirectory()))
        stack.enter_context(patch.object(auth_db,'DB_PATH',root/'auth.db'));stack.enter_context(patch.object(courses_db,'COURSES_DB_PATH',root/'courses.db'))
        auth_db.init_auth_db();courses_db.init_courses_db();lf.init_learning_feedback()
        app=FastAPI();app.include_router(lf.router);self.client=stack.enter_context(TestClient(app))
        self.users={}
        # Sessions of distinct real fixture accounts, created entirely in the disposable store.
        for n in range(1,9):
            u=auth_db.create_user('student'+str(n),'test'+str(n)+'@invalid.test','only-test-password')
            self.users[n]={'Authorization':'Bearer '+auth_db.create_session(u['id'])}
        self.call=lambda m,p,u=None,**kw:self.client.request(m,BASE+p,headers=self.users.get(u,{}),**kw)

    def test_only_selected_snapshot_bound_account_revoked_on_new_revision(self):
        self.assertEqual(self.call('POST','/reviews',json=SAMPLE).status_code,401)
        self.assertEqual(self.call('POST','/reviews?account=2',1,json=SAMPLE).status_code,409)
        t=self.call('POST','/reviews',1,json=SAMPLE);self.assertEqual(t.status_code,201,t.text); t=t.json();rid=t['id'];p='/reviews/'+rid
        with courses_db.get_courses_conn() as db:self.assertNotEqual(t['token'],db.execute('SELECT token_hash FROM lf_reviews').fetchone()[0])
        self.assertEqual(self.call('GET',p,2).status_code,404)
        self.assertEqual(self.call('POST','/accept-review',1,json={'token':t['token']}).status_code,409)
        def accept(u):return self.call('POST','/accept-review',u,json={'token':t['token']}).status_code
        with ThreadPoolExecutor(2) as pool:states=list(pool.map(accept,[2,3]))
        self.assertEqual(sorted(states),[200,404]);teacher=states.index(200)+2;other=5
        self.assertEqual(self.call('GET',p,other).status_code,404)
        r=self.call('GET',p,teacher).json();self.assertEqual([x['answer'] for x in r['versions']],['Решение v1'])
        self.assertNotIn('email',str(r));self.assertNotIn('token',str(r))
        self.assertEqual(self.call('POST',p+'/feedback',1,json={'revision':1,'notes':['',''],'comment':'test'}).status_code,404)
        for notes,status in [([''],422),(['Обосновано','Нужен пример'],200),(['',''],409)]:
            self.assertEqual(self.call('POST',p+'/feedback',teacher,json={'revision':1,'notes':notes,'comment':'Уточните пример.'}).status_code,status)
        self.assertEqual(self.call('GET',p,1).json()['versions'][0]['comment'],'Уточните пример.')
        self.assertEqual(self.call('POST',p+'/renew',1).status_code,409)
        new=self.call('POST',p+'/revise',1,json={'expectedRevision':1,'answer':'Решение v2'});self.assertEqual(new.status_code,200);new=new.json()
        self.assertEqual(accept(teacher),404);self.assertEqual(self.call('GET',p,teacher).status_code,404)
        self.assertEqual(self.call('POST','/accept-review',other,json={'token':new['token']}).status_code,200)
        self.assertNotIn('Решение v1',self.call('GET',p,other).text);self.assertNotIn('Уточните пример',self.call('GET',p,other).text)
        self.assertEqual(len(self.call('GET',p,1).json()['versions']),2)
        self.assertEqual(self.call('POST',p+'/revoke',1).status_code,200);self.assertEqual(self.call('GET',p,other).status_code,404)
        self.assertEqual(self.call('DELETE',p,teacher).status_code,404);self.assertEqual(self.call('DELETE',p,1).status_code,200)
        self.assertEqual(self.call('GET',p,1).status_code,404)

    def test_expiry_validation_and_private_listing(self):
        t=self.call('POST','/reviews',1,json=SAMPLE).json(); r='/reviews/'+t['id']
        with courses_db.get_courses_conn() as db:db.execute("UPDATE lf_reviews SET until='1999-01-01' WHERE id=?",(t['id'],))
        self.assertEqual(self.call('POST','/accept-review',2,json={'token':t['token']}).status_code,404)
        self.assertEqual(self.call('GET','/desk',2).json(),{'mine':[],'incoming':[],'groups':[]})
        renewed=self.call('POST',r+'/renew',1).json();self.assertNotEqual(renewed['token'],t['token'])
        self.assertEqual(self.call('POST','/accept-review',2,json={'token':renewed['token']}).status_code,200)
        self.assertEqual(self.call('POST','/reviews',1,json={**SAMPLE,'answer':'x'*200000}).status_code,413)
        self.assertEqual(self.call('POST','/reviews',1,json={**SAMPLE,'answer':' '*10}).status_code,422)
        self.assertEqual(self.call('POST','/reviews',1,json={**SAMPLE,'other':'private'}).status_code,422)
        self.assertEqual(self.client.post(BASE+r+'/revoke',headers={**self.users[1],"origin":"https://other.invalid"}).status_code,403)
        self.assertTrue(self.call('GET',r,1).json()['active'])
        self.assertEqual(self.call('POST',r+'/revise',1,json={"expectedRevision":3,"answer":"Другая"}).status_code,409)

    def test_consent_suppression_version_and_actual_first_attempt(self):
        courses_db.upsert_course(fixture(),1,0,author='Автор');courses_db.publish_course('feedback_fixture',1,1,'public')
        p='/courses/feedback_fixture'; report=lambda:self.call('GET',p+'/analytics',1).json()['steps']
        emit=lambda user,kind='pass',rev=2,step='q':self.call('POST',p+'/signals',user,json={'revision':rev,'stepId':step,'kind':kind})
        self.assertFalse(self.call('GET',p+'/consent',2).json()['enabled'])
        self.assertEqual(emit(2).status_code,403);self.assertEqual(self.call('PUT',p+'/consent',1,json={'enabled':True}).status_code,404)
        self.assertEqual(self.call('GET',p+'/analytics',2).status_code,404)
        for uid in range(2,9):
            self.assertEqual(self.call('PUT',p+'/consent',uid,json={'enabled':True}).status_code,200)
            if uid==7:emit(uid,'help')
            if uid==8:emit(uid,'miss')
            for _ in range(2):self.assertEqual(emit(uid).status_code,200)
            if uid==5:self.assertEqual(report(),[])
        row=report()[0];self.assertEqual((row['reached'],row['attempted'],row['independent'],row['helped']),(7,7,5,None))
        self.assertEqual(emit(3,'pass',step='a').status_code,422)
        self.assertEqual(emit(3,'reached',step='unknown').status_code,404)
        self.assertEqual(emit(3,rev=1).status_code,409)
        self.assertEqual(self.call('PUT',p+'/consent',2,json={'enabled':False}).status_code,200)
        self.assertEqual(report()[0]['independent'],None);self.assertEqual(report()[0]['reached'],6)
        course=fixture();course['modules'][0]['steps'][0]['title']='Новый шаг';courses_db.upsert_course(course,1,2,author='Автор')
        courses_db.publish_course('feedback_fixture',1,3,'public')
        self.assertEqual(emit(3).status_code,409);self.assertEqual(emit(3,rev=4).status_code,200)
        self.assertEqual(report()[0]['title'],'Проверяемый шаг');self.assertEqual(report()[0]['revision'],2)
        self.assertNotIn('answer',json.dumps(report()))
        courses_db.withdraw_course('feedback_fixture',1,4)
        self.assertEqual(emit(3,rev=4).status_code,404)
        self.assertEqual(self.call('GET','/consents',3).json()['courses'],[{'id':'feedback_fixture','title':'Программа снята с публикации'}])
        self.assertEqual(self.call('PUT',p+'/consent',3,json={'enabled':False}).status_code,200)

    def test_closed_group_scope_assignments_and_leaving(self):
        t=self.call('POST','/groups',1,json={'title':'Малая группа'}).json();p='/groups/'+t['id']
        self.assertEqual(self.call('GET',p,2).status_code,404)
        for uid in (2,3):self.assertEqual(self.call('POST','/join-group',uid,json={'token':t['token'],'alias':str(uid)}).status_code,200)
        self.assertEqual(self.call('GET',p,2).json()['members'],[])
        assignment={'title':'Вариант ЕГЭ','instructions':'Решите вариант №2.','due':'2099-01-01'}
        self.assertEqual(self.call('POST',p+'/assign',2,json=assignment).status_code,404)
        self.assertEqual(self.call('POST',p+'/assign',1,json={**assignment,'courseId':'missing'}).status_code,404)
        aid=self.call('POST',p+'/assign',1,json=assignment).json()['id'];mark=p+'/assignments/'+aid+'/mark'
        self.assertEqual(self.call('PUT',mark,4,json={'done':True}).status_code,404)
        self.assertEqual(self.call('PUT',mark,2,json={'done':True}).status_code,200)
        self.assertEqual(self.call('GET',p,1).json()['tasks'][0]['completed'],1)
        self.assertNotIn('completed',self.call('GET',p,3).json()['tasks'][0])
        mid=next(r['id'] for r in self.call('GET',p,1).json()['members'] if r['alias']=='2')
        self.assertEqual(self.call('DELETE',p+'/members/'+mid,1).status_code,200)
        self.assertEqual(self.call('GET',p,1).json()['tasks'][0]['completed'],0)
        self.assertEqual(self.call('GET',p,2).status_code,404);self.assertEqual(self.call('POST','/join-group',2,json={'token':t['token'],'alias':'2'}).status_code,404)
        self.assertEqual(self.call('POST',p+'/leave',3).status_code,200);self.assertEqual(self.call('GET',p,3).status_code,404)
        self.assertEqual(self.call('DELETE',p,1).status_code,200)

if __name__=='__main__':unittest.main()
