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
    random.seed(3)
    for c,fips in (('29','18057'),('32','18063'),('41','18081')):
        pins=sorted({x[0] for x in S[(2025,c)] if len(x[0])==18}); w=random.sample(pins,900); g=nsi(fips)
        if c=='29':
            L=lots(PAR,'STPRCLNO_UNFORMATTED',w,lambda z:z,'STPRCLNO_UNFORMATTED,sq_ft_res,year_built,num_floors'); hit={k:within(g,v[1]) for k,v in L.items()}
            for b in 'BSC':
                for f in (1,2):
                    r=[hit[k]['sqft']/v[0]['sq_ft_res'] for k,v in L.items() if hit[k] and (v[0]['sq_ft_res'] or 0)>300 and hit[k]['found_type']==b and hit[k]['num_story']==f]
                    if len(r)>20: p('   found',b,'levels',f,len(r),'within 2%',round(sum(abs(z-1)<.02 for z in r)/len(r),2),'NSI bigger',round(sum(z>1.02 for z in r)/len(r),2),'ratio quartiles',[round(z,2) for z in st.quantiles(r,n=4)])
            p('   levels right',round(sum((str(v[0]['num_floors'])[:1]=='1')==(hit[k]['num_story']==1) for k,v in L.items() if hit[k])/max(1,sum(bool(x) for x in hit.values())),3)); continue
        L={}; dashed=0
        for sh in (lambda z:z,dash):
            o=lots(IN,'state_parcel_id',w,sh,'state_parcel_id,prop_add,dlgf_prop_address,prop_city,prop_zip,tax_school'); p(c,'ids','plain' if sh('4')=='4' else 'dashed',len(o)); L.update(o)
            if sh is not dash and len(o)>800: break
        hit={k:within(g,v[1]) for k,v in L.items()}; p(c,'lots',len(L),'with a house in NSI',sum(bool(x) for x in hit.values())); p('   address',{f:sum(bool(re.match(r'\d',str(v[0][f]))) for v in L.values()) for f in('prop_add','dlgf_prop_address')},C(v[0]['prop_city'] for v in L.values()).most_common(5),C(v[0]['tax_school'] for v in L.values()).most_common(6))
        a={}
        for k in range(0,300,50):
            r=q(ADR,where='state_parcel_id IN ('+','.join("'"+z+"','"+dash(z)+"'" for z in w[k:k+50])+')',outFields='state_parcel_id,geohousenum,geostreetname,add_number,st_name,geofulladdress,geocity,geozip')
            for f in r.get('features',[]): a[re.sub(r'\D','',f['attributes']['state_parcel_id'])]=f['attributes']
            if r.get('error'): p('adr err',r['error']); break
        p('   address points for 300 lots',len(a),'full',sum(bool(x['geofulladdress']) for x in a.values()),'number+name',sum(bool(x['geohousenum'] and x['geostreetname']) for x in a.values()),'add_number',sum(bool(x['add_number']) for x in a.values()),[re.sub(r'\d','9',str(x['geofulladdress'])) for x in list(a.values())[:3]],C(x['geocity'] for x in a.values()).most_common(4))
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

def hp():
    B='https://hydro.nationalmap.gov/arcgis/rest/services/3DHP_all/FeatureServer'
    j=json.loads(get(B+'?f=json')); w=[l for l in j['layers'] if re.search('waterbody',l['name'],re.I)]; p('3DHP',[(l['id'],l['name']) for l in j['layers']][:14])
    for nm,env in (('Marion','-86.33,39.63,-85.93,39.93'),('Johnson','-86.25,39.34,-85.95,39.64'),('Hendricks','-86.70,39.60,-86.33,39.93'),('Hamilton','-86.24,39.93,-85.86,40.22')):
        for u in (B+'/'+str(w[0]['id']),NHD+'/12'):
            r=q(u,where='1=1',geometry=env,geometryType='esriGeometryEnvelope',inSR='4326',returnCountOnly='true'); p('  ',nm,u[-30:],r.get('count'),r.get('error'))
for f in (sales,test,hp):
    try: f()
    except Exception as e: p('ERROR',f.__name__,str(e)[:300])
