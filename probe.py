# How good is the federal structure inventory (NSI, Army Corps of Engineers) for house facts? Against Marion County's own
# records of 2009 and Hamilton County's. Only overall accuracy is printed.
import urllib.request, urllib.parse, json, gzip, collections, math, re, time, statistics as st, io
p=lambda *a: print('[OUT]',*a,flush=True)
UA={'User-Agent':'Mozilla/5.0 (weekly sales data for deal-breaker)'}
def get(u,t=300,n=3,data=None):
    for k in range(n):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=UA,data=data),timeout=t).read()
        except Exception as e: err=e; time.sleep(3)
    raise err
KX,KY=111320*math.cos(math.radians(39.8)),110574
def nsi(f):
    r=[]
    for x in json.loads(get('https://nsi.sec.usace.army.mil/nsiapi/structures?fips='+f,900))['features']:
        q=x['properties']
        if str(q.get('occtype','')).startswith('RES1'): r.append((q['x']*KX,q['y']*KY,q))
    g=collections.defaultdict(list)
    for a in r: g[int(a[0]//60),int(a[1]//60)].append(a)
    return g
def near(g,x,y,m):
    best=None
    for i in (-1,0,1):
        for j in (-1,0,1):
            for a in g.get((int(x//60)+i,int(y//60)+j),()):
                d=math.hypot(a[0]-x,a[1]-y)
                if d<=m and (not best or d<best[0]): best=(d,a[2])
    return best
def judge(name,rows):
    # rows: (true sqft, true year, true stories or None, true basement or None, nsi)
    r=[math.log(q['sqft']/s) for s,y,f,b,q in rows if q.get('sqft') and s]
    a=sorted(abs(x) for x in r)
    p(name,'matched',len(rows),'| size: same within 2%',round(sum(x<.02 for x in a)/len(a),3),'5%',round(sum(x<.05 for x in a)/len(a),3),'10%',round(sum(x<.1 for x in a)/len(a),3),'20%',round(sum(x<.2 for x in a)/len(a),3),'| middle ratio',round(math.exp(st.median(r)),3),'| off by 30%+',round(sum(x>.3 for x in a)/len(a),3))
    y=[abs(q['med_yr_blt']-y) for s,y,f,b,q in rows if y and q.get('med_yr_blt')]
    if y: p('   year: within 3',round(sum(v<=3 for v in y)/len(y),3),'5',round(sum(v<=5 for v in y)/len(y),3),'10',round(sum(v<=10 for v in y)/len(y),3),'20',round(sum(v<=20 for v in y)/len(y),3))
    f=collections.Counter((t,q['num_story']) for s,y,t,b,q in rows if t); n=sum(f.values())
    if n: p('   levels (county, nsi)',f.most_common(9),'right',round(sum(v for (t,u),v in f.items() if (t>=1.9)==(u>=2))/n,3))
    b=collections.Counter((bool(t),q['found_type']=='B') for s,y,f2,t,q in rows if t is not None); n=sum(b.values())
    if n: p('   basement (county, nsi)',dict(b),'right',round(sum(v for (t,u),v in b.items() if t==u)/n,3))
def marion():
    L=json.loads(gzip.decompress(get('https://raw.githubusercontent.com/ariebitton-sys/deal-breaker/sales-data/lots.json.gz')))['lots']
    g=nsi('18097'); rows=[]
    for v in L.values():
        if not v[10]: continue
        h=v[10]; n=near(g,v[1]*KX,v[0]*KY,18)
        if n: rows.append((h[1],h[0],(2 if h[3] else 1)+(.5 if h[4] else 0),h[5]>0,n[1]))
    p('lots',len(L)); judge('Marion',rows); judge('Marion, 1 level after 1950',[r for r in rows if r[2]==1 and r[1]>=1950])
def hamilton():
    B='https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/HamCoParcelLabels/MapServer'
    j=json.loads(get(B+'?f=json')); p('Labels service says:',re.sub('<[^>]+>','',' | '.join(str(j.get(k)) for k in('serviceDescription','description','copyrightText','documentInfo')))[:600])
    for u in ('/info/iteminfo?f=json','/0?f=json'):
        k=json.loads(get(B+u)); p(u,re.sub('<[^>]+>','',str({x:k.get(x) for x in('description','summary','licenseInfo','accessInformation','geometryType','copyrightText')}))[:500])
    k=json.loads(get('https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/HamCoParcelsPublic/MapServer/info/iteminfo?f=json')); p('Parcels iteminfo',re.sub('<[^>]+>','',str({x:k.get(x) for x in('description','summary','licenseInfo','accessInformation')}))[:500])
for f in (marion,hamilton):
    try: f()
    except Exception as e: p('ERROR',f.__name__,str(e)[:300])
