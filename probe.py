import urllib.request, urllib.parse, json, time, collections
p=lambda *a: print('[OUT]',*a,flush=True)
def q(u,**k):
    for n in range(3):
        try: return json.loads(urllib.request.urlopen(urllib.request.Request(u+'/query',data=urllib.parse.urlencode({'f':'json',**k}).encode(),headers={'User-Agent':'Mozilla/5.0'}),timeout=90).read())
        except Exception as e: err=str(e)[:100]; time.sleep(5)
    return {'error':err}
H='https://hydro.nationalmap.gov/arcgis/rest/services/'
j=json.loads(urllib.request.urlopen(urllib.request.Request(H+'3DHP_all/FeatureServer/60?f=json',headers={'User-Agent':'Mozilla/5.0'}),timeout=90).read()); p([f['name'] for f in j['fields']],j.get('maxRecordCount'))
for nm,env in (('Marion','-86.33,39.63,-85.93,39.93'),('Johnson','-86.25,39.34,-85.95,39.64'),('Hendricks','-86.70,39.60,-86.33,39.93'),('Hamilton','-86.24,39.93,-85.86,40.22')):
    for u in ('3DHP_all/FeatureServer/60','nhd/MapServer/12'):
        g=dict(geometry=env,geometryType='esriGeometryEnvelope',inSR='4326'); r=q(H+u,where='1=1',returnCountOnly='true',**g); p(nm,u,r.get('count'),r.get('error'))
        if '3DHP' in u:
            s=q(H+u,where='1=1',outFields='*',returnGeometry='false',resultRecordCount='1000',**g); p('   types',collections.Counter(str(f['attributes'].get('featuretypelabel')) for f in s.get('features',[])).most_common(6),collections.Counter(str(f['attributes'].get('workunitid')) for f in s.get('features',[])).most_common(3))
