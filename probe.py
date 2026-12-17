# Three more counties: can each sale be placed on the map, which sales are real, and which water map to use. Counts only.
import urllib.request, urllib.parse, json, gzip, collections, math, re, time, statistics as st, io, zipfile, csv
csv.field_size_limit(10**9)
p=lambda *a: print('[OUT]',*a,flush=True)
UA={'User-Agent':'Mozilla/5.0 (weekly sales data for deal-breaker)'}
def get(u,t=120,n=3,data=None,h=None):
    for k in range(n):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers={**UA,**(h or {})},data=data),timeout=t).read()
        except Exception as e: err=e; time.sleep(3)
    raise err
def q(layer,**k):
    k={'f':'json','returnGeometry':'false','outSR':'4326',**k}; return json.loads(get(layer+'/query',data=urllib.parse.urlencode(k).encode()))
C=collections.Counter
IN='https://gisdata.in.gov/server/rest/services/Hosted/Parcel_Boundaries_of_Indiana_Current/FeatureServer/0'
HAM='https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/HamCoParcelLabels/MapServer/0'
NHD='https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer'
S={}
def sales():
    for y in (2026,2025):
        z=zipfile.ZipFile(io.BytesIO(get(f'https://www.stats.indiana.edu/sdfdata/SDF_{y}.zip',600)))
        def rows(n):
            h=z.open(n).read(4); enc='utf-16' if h[:2] in (b'\xff\xfe',b'\xfe\xff') else 'utf-8-sig'
            return csv.DictReader(io.TextIOWrapper(z.open(n),encoding=enc,errors='replace',newline=''),delimiter='\t')
        pc={r['SDF_ID']:r for r in rows('SALEPARCEL.txt') if r['SDF_ID'][:4] in('C29-','C32-','C41-')}
        for r in rows('SALEDISC.txt'):
            c=r['County_ID'].zfill(2); a=pc.get(r['SDF_ID'])
            if c in('29','32','41') and a and a['P2_6_Prop_Class_Code'][:2]=='51':
                pin=re.sub(r'\D','',a['P2_1_Parcel_Num_Verified']) or re.sub(r'\D','',a['A1_Parcel_Number'])
                av=float(a['P2_2_AV_Land'] or 0)+float(a['P2_3_AV_Improvement'] or 0); pr=float(r['E1_Sales_Price'] or 0)/100
                bad=any(r[k]=='Y' for k in('B4_Trade','B6_Partial_Interest','B8_Court_Order','B10_Charity','C1_Sheriff_Sale','C2_Short_Sale','C3_Quitclaim','C4_Auction')) or pr<15000 or float(r['C9_Num_Parcels'] or 1)>1
                S.setdefault((y,c),[]).append((pin,pr,av,r['P2_16_Valid_Trending'],bad,a['A1_Subdiv_Name'].strip(),a['A7_Legal_Description'].strip(),a['A5_Street1'].strip(),r['D1_Physical_Change'],r['C7_Conveyance_Date'][:7]))
    for k,v in sorted(S.items()):
        for f in 'YN':
            w=[x for x in v if x[3]==f]; ok=[x for x in w if not x[4]]; t=sorted(x[1]/x[2] for x in ok if x[2]>20000)
            p(k,'valid',f,len(w),'| otherwise fine',len(ok),'| price to assessed value',[round(t[int(len(t)*z)],2) for z in(.05,.25,.5,.75,.95)] if len(t)>9 else t,'| changed since',C(x[8] for x in ok).most_common(3))
def dash(x): return f'{x[0:2]}-{x[2:4]}-{x[4:6]}-{x[6:9]}-{x[9:12]}.{x[12:15]}-{x[15:18]}'

PAR='https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/HamCoParcelsPublic/MapServer/0'
ADR='https://gisdata.in.gov/server/rest/services/Hosted/Address_Points_of_Indiana_Current/FeatureServer/0'
KX,KY=111320*math.cos(math.radians(39.8)),110574
def ins(p0,r):
    x,y=p0; h=False
    for (x1,y1),(x2,y2) in zip(r,r[1:]):
        if (y1>y)!=(y2>y) and x<(x2-x1)*(y-y1)/(y2-y1)+x1: h=not h
    return h
def nsi(f):
    g=collections.defaultdict(list)
    for x in json.loads(get('https://nsi.sec.usace.army.mil/nsiapi/structures?fips='+f,900))['features']:
        a=x['properties']
        if str(a.get('occtype','')).startswith('RES1'): g[int(a['x']/.002),int(a['y']/.002)].append(a)
    return g
def within(g,r):
    xs=[a for a,b in r]; ys=[b for a,b in r]; o=[]
    for i in range(int(min(xs)/.002)-1,int(max(xs)/.002)+2):
        for j in range(int(min(ys)/.002)-1,int(max(ys)/.002)+2): o+=[a for a in g.get((i,j),()) if ins((a['x'],a['y']),r)]
    return max(o,key=lambda a:a['sqft']) if o else None
import random
def lots(layer,key,pins,sh,fields):
    o={}
    for i in range(0,len(pins),60):
        r=q(layer,where=key+' IN ('+','.join("'"+sh(z)+"'" for z in pins[i:i+60])+')',outFields=fields,returnGeometry='true',geometryPrecision='6')
        for f in r.get('features',[]):
            if (f.get('geometry') or {}).get('rings'): o[re.sub(r'\D','',f['attributes'][key])]=(f['attributes'],max(f['geometry']['rings'],key=len))
    return o
def test():
    random.seed(2)
    for c,fips in (('29','18057'),('32','18063'),('41','18081')):
        pins=sorted({x[0] for x in S[(2025,c)] if len(x[0])==18}); w=random.sample(pins,1200); g=nsi(fips)
        L=lots(PAR,'STPRCLNO_UNFORMATTED',w,lambda z:z,'STPRCLNO_UNFORMATTED,SUBDIVNAME,LOCADDRESS,LOCZIP,LOCCITY,sq_ft_res,year_built,num_floors') if c=='29' else lots(IN,'state_parcel_id',w,dash,'state_parcel_id,prop_add,dlgf_prop_address,prop_city,prop_zip,tax_school')
        hit={k:within(g,v[1]) for k,v in L.items()}; n=sum(bool(x) for x in hit.values()); p(c,'lots',len(L),'with a house in NSI',n)
        new=sum(1 for x in S[(2025,c)] if x[0] in L and not hit[x[0]]); 
        if c=='29':
            r=[(v[0],hit[k]) for k,v in L.items() if hit[k] and (v[0]['sq_ft_res'] or 0)>300]; a=[abs(math.log(h['sqft']/x['sq_ft_res'])) for x,h in r]; y=[abs(h['med_yr_blt']-x['year_built']) for x,h in r if x['year_built']]
            p('   NSI against the county: within 2%',round(sum(z<.02 for z in a)/len(a),3),'10%',round(sum(z<.1 for z in a)/len(a),3),'ratio',[round(sorted(h['sqft']/x['sq_ft_res'] for x,h in r)[int(len(r)*z)],2) for z in(.1,.25,.5,.75,.9)],'year within 5',round(sum(z<=5 for z in y)/len(y),3),'10',round(sum(z<=10 for z in y)/len(y),3),'| sub filled',sum(bool((v[0]['SUBDIVNAME'] or '').strip()) for v in L.values()),C((v[0]['SUBDIVNAME'] or '').strip() for v in L.values()).most_common(8))
            p('   built after 2018, no NSI',sum(1 for k,v in L.items() if not hit[k] and (v[0]['year_built'] or 0)>2018),'of',sum(1 for k in L if not hit[k]))
        else: p('   address',{f:sum(bool(re.match(r'\d',str(v[0][f]))) for v in L.values()) for f in('prop_add','dlgf_prop_address')},C(v[0]['prop_city'] for v in L.values()).most_common(6),C(v[0]['tax_school'] for v in L.values()).most_common(6))
def adr():
    j=json.loads(get(ADR+'?f=json')); p('address points',[f['name'] for f in j['fields']])
    for c in ('HENDRICKS','JOHNSON','HAMILTON'):
        for w in (f"upper(county) LIKE '{c}%'",f"upper(geocity)='X'"):
            k=q(ADR,where=w,returnCountOnly='true'); p('  ',c,w[:20],k if 'error' not in k else str(k)[:120]); break
def nhd():
    env={'geometry':'-86.33,39.63,-85.93,39.93','geometryType':'esriGeometryEnvelope','inSR':'4326'}
    def pages(l,**k):
        o=[];off=0
        while 1:
            j=q(l,resultOffset=off,resultRecordCount=500,returnGeometry='true',geometryPrecision='6',**k); f=j.get('features',[])
            if j.get('error'): p('err',j['error']); return o
            o+=f; off+=len(f)
            if not f or (len(f)<500 and not j.get('exceededTransferLimit')): return o
    def area(r): 
        a=sum((x1-r[0][0])*(y2-r[0][1])-(x2-r[0][0])*(y1-r[0][1]) for (x1,y1),(x2,y2) in zip(r,r[1:])); return abs(a/2)*KX*KY/4046.86
    A=[f['geometry']['rings'][0] for f in pages('https://gis.indy.gov/server/rest/services/OpenData/OpenData_Hydro/MapServer/1',where='1=1',outFields='OBJECTID') if (f.get('geometry') or {}).get('rings')]
    n=pages(NHD+'/12',where='1=1',outFields='FTYPE',**env); p('nhd types',C(str(f['attributes'].get('FTYPE') or f['attributes'].get('ftype')) for f in n).most_common(6)); B=[f['geometry']['rings'][0] for f in n if (f.get('geometry') or {}).get('rings')]
    for nm,X in(('county',A),('nhd',B)): p(nm,len(X),'acres',C('<.1' if a<.1 else '<.5' if a<.5 else '<1' if a<1 else '<5' if a<5 else '5+' for a in map(area,X)).most_common())
    mid=lambda r:(sum(x for x,y in r)/len(r),sum(y for x,y in r)/len(r)); gB=collections.defaultdict(list)
    for r in B:
        xs=[a for a,b in r]; ys=[b for a,b in r]
        for i in range(int(min(xs)/.005),int(max(xs)/.005)-0+(-1 if 0 else 1)):
            for j in range(int(min(ys)/.005),int(max(ys)/.005)+1): gB[i,j].append(r)
    for lo,hi in((.3,1),(1,5),(5,1e9)):
        t=[r for r in A if lo<=area(r)<hi]; f=sum(1 for r in t if any(ins(mid(r),b) for di in(-1,0,1) for dj in(-1,0,1) for b in gB.get((int(mid(r)[0]/.005)+di,int(mid(r)[1]/.005)+dj),()))); p('   county water',lo,hi,'acres:',len(t),'also in NHD',f)
for f in (sales,test,adr,nhd):
    try: f()
    except Exception as e: p('ERROR',f.__name__,str(e)[:300])
