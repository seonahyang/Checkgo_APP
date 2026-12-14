"""Local-only concurrent RPC tests. Uses the disposable DB from test-policy-db.sh."""
import concurrent.futures
import json
import os
import pathlib
import re
import subprocess
import uuid

if os.environ.get('CHECKGO_TEST_DIR') and not os.path.isabs(os.environ['CHECKGO_TEST_DIR']):
    raise ValueError('Local socket directory required')
DB = (pathlib.Path(os.environ.get('CHECKGO_TEST_DIR', '/tmp')) / 'checkgo-policy-last-db').read_text().strip()
if not re.fullmatch(r'checkgo_policy_test_\d+', DB):
    raise SystemExit('Not a disposable test DB')
USER = '00000000-0000-0000-0000-000000000002'
PREFIX = f"set role authenticated; select set_config('request.jwt.claim.sub','{USER}',false); "

def sql(query, must_pass=True):
    result = subprocess.run(['psql', '-X', '-h', os.environ.get('CHECKGO_TEST_DIR', '127.0.0.1'), '-p', '55439', '-d', DB,
                             '-v', 'ON_ERROR_STOP=1', '-Atq', '-c', PREFIX + query], text=True, capture_output=True)
    if must_pass and result.returncode:
        raise AssertionError(result.stderr)
    return result

def last(query):
    return sql(query).stdout.strip().splitlines()[-1]

place = int(last(f"select id from public.places where user_id='{USER}' and name='본가'"))
cat = int(last("select id from public.categories where name='테스트 식품'"))
item = int(last(f"select id from public.checkgo_resolve_item('동시성 검증',{cat},'개')"))
stamp = last('select clock_timestamp()')
request = uuid.uuid4()
items = json.dumps([dict(item_id=item, unit_version=1, brand='A', purchase_unit='개', conversion_ratio=1, quantity=1, line_total=1000)], ensure_ascii=False)
query = f"select public.checkgo_record_purchase_v2('{request}',{place},'{stamp}',1000,'{items}')"
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(sql, [query, query]))
assert results[0].stdout.splitlines()[-1] == results[1].stdout.splitlines()[-1], 'duplicate response IDs differ'
assert last(f'select current_quantity from public.inventories where item_id={item}') == '1', 'duplicate purchase credited twice'
inv = int(last(f'select id from public.inventories where item_id={item}'))
stamp = last('select clock_timestamp()')
queries = [f"select public.checkgo_consume_inventory_v2('{uuid.uuid4()}',{inv},1,1,'{stamp}')" for _ in range(2)]
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(lambda q: sql(q, False), queries))
assert sum(r.returncode == 0 for r in results) == 1, 'exactly one consume should succeed'
assert any('Insufficient stock' in r.stderr for r in results), 'loser must report insufficient stock'
assert last(f'select current_quantity from public.inventories where id={inv}') == '0', 'negative/lost inventory update'
stamp = last('select clock_timestamp()')
queries = [f"select public.checkgo_record_purchase_v2('{uuid.uuid4()}',{place},'{stamp}',1000,'{items}')",
           f"select public.checkgo_change_base_unit('{uuid.uuid4()}',{item},1,'팩',0.1)"]
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(lambda q: sql(q, False), queries))
assert results[1].returncode == 0, results[1].stderr
if results[0].returncode:
    assert 'Unit version changed' in results[0].stderr
    assert float(last(f'select current_quantity from public.inventories where id={inv}')) == 0
else:
    assert float(last(f'select current_quantity from public.inventories where id={inv}')) == 0.1
assert last(f'select base_unit from public.user_items where id={item}') == '팩'
print('Concurrent duplicate purchase, oversell prevention, and unit-change race tests passed.')
