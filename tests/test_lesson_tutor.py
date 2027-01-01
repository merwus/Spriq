import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
import lesson_tutor as tutor


class TutorTest(unittest.TestCase):
    def setUp(self):
        app=FastAPI();app.include_router(tutor.router)
        self.client=TestClient(app)
        self.body={'title':'Расход','prompt':'Сравните затраты на продукты','answer':'Все одинаково','excerpts':['Сравните одну и ту же массу.','Проверьте единицы.']}
    def test_selects_existing_fragment_never_outputs_free_text(self):
        with patch.object(tutor.study_ai,'_model_response',return_value=({'index':1},'Qwen-fixture')):
            r=self.client.post('/api/learning/tutor',json=self.body)
        self.assertEqual(r.json(),{'engine':'local-ai','index':1,'model':'Qwen-fixture'})
        self.assertEqual(r.headers.get('cache-control'),'no-store')
    def test_unavailable_out_of_range_bool_and_extra_fields_fall_back(self):
        for result in [None,({'index':-1},'q'),({'index':2},'q'),({'index':True},'q'),({'index':0,'text':'unverified'},'q')]:
            with patch.object(tutor.study_ai,'_model_response',return_value=result):
                self.assertEqual(tutor.select_excerpt('a','b','c',['d'])['engine'],'course')
    def test_bounded_request_origin_and_no_answer_key(self):
        for data in [{**self.body,'key':'forbidden'},{**self.body,'answer':'x'*401},{**self.body,'excerpts':['x'*421]},{}]:
            with patch.object(tutor.study_ai,'_model_response') as model:
                r=self.client.post('/api/learning/tutor',json=data);self.assertEqual(r.status_code,422);model.assert_not_called()
        r=self.client.post('/api/learning/tutor',json=self.body,headers={'Sec-Fetch-Site':'cross-site'});self.assertEqual(r.status_code,403)
