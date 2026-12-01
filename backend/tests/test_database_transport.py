"""Exercise the actual gateway helper without credentials or a database."""
import ast
import types
import unittest
from pathlib import Path
from typing import Any
import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

source = ast.parse((Path(__file__).parents[1] / 'app/main.py').read_text(encoding='utf-8'))
function = next(n for n in source.body if isinstance(n, ast.AsyncFunctionDef) and n.name == 'supabase')

class TransportTests(unittest.IsolatedAsyncioTestCase):
    def helper(self, failure):
        calls = []
        class Client:
            def __init__(self, **kwargs): pass
            async def __aenter__(self): return self
            async def __aexit__(self, *args): pass
            async def request(self, *args, **kwargs):
                calls.append(args)
                if failure: raise failure
                return httpx.Response(200, json=[{'id':'sample'}])
        scope = {'Any':Any,'HTTPException':HTTPException,'settings':lambda:types.SimpleNamespace(supabase_url='https://example.invalid',supabase_anon_key='test'),
                 'httpx':types.SimpleNamespace(AsyncClient=Client,TimeoutException=httpx.TimeoutException,RequestError=httpx.RequestError)}
        exec(compile(ast.Module(body=[function],type_ignores=[]),'<actual-supabase-helper>','exec'),scope)
        return scope['supabase'],calls

    async def test_read_timeout_explicit_and_not_retried(self):
        helper,calls=self.helper(httpx.ReadTimeout('timeout'))
        with self.assertRaises(HTTPException) as found: await helper('customers','Bearer test')
        self.assertEqual(found.exception.status_code,504)
        self.assertIn('客户数量暂时未知',found.exception.detail)
        self.assertEqual(len(calls),1)

    async def test_write_timeout_does_not_assert_failure_or_retry(self):
        helper,calls=self.helper(httpx.ReadTimeout('timeout'))
        with self.assertRaises(HTTPException) as found: await helper('followups','Bearer test','POST',{})
        self.assertIn('未确认保存结果',found.exception.detail)
        self.assertEqual(len(calls),1)

    async def test_success_preserved(self):
        helper,_=self.helper(None)
        self.assertEqual(await helper('customers','Bearer test'),[{'id':'sample'}])

    async def test_timeout_keeps_cors_and_json(self):
        helper,_=self.helper(httpx.ReadTimeout('timeout'))
        app=FastAPI()
        app.add_middleware(CORSMiddleware,allow_origins=['https://work.101921.xyz'])
        @app.get('/probe')
        async def probe(): return await helper('customers','Bearer test')
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as c:
            r=await c.get('/probe',headers={'Origin':'https://work.101921.xyz'})
        self.assertEqual(r.status_code,504)
        self.assertEqual(r.headers['access-control-allow-origin'],'https://work.101921.xyz')
        self.assertIn('detail',r.json())

if __name__ == '__main__': unittest.main()
