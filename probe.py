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
def cors():
    for u in ('https://nsi.sec.usace.army.mil/nsiapi/structures?bbox=-86.2,39.60,-86.2,39.602,-86.198,39.602,-86.198,39.60,-86.2,39.60',HAM+'?f=json',IN+'?f=json',NHD+'?f=json','https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/HamCoHydro/FeatureServer/17?f=json'):
        try:
            r=urllib.request.urlopen(urllib.request.Request(u,headers={**UA,'Origin':'https://ariebitton-sys.github.io'}),timeout=60); b=r.read(); p('cors',u[:75],r.status,r.headers.get('Access-Control-Allow-Origin'),len(b),b[:60])
        except Exception as e: p('cors',u[:75],'ERR',str(e)[:100])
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
def legal():
    v=S[(2025,'41')]; p('johnson legal filled',sum(bool(x[6]) for x in v),len(v))
    shape=C(re.sub(r'[A-Za-z]+','a',re.sub(r'\d+','9',x[6]))[:40] for x in v); p('shapes',shape.most_common(14))
    n=C(); 
    for x in v:
        t=x[6].upper(); t=re.sub(r'\b(LOTS?|L|NUMBER|NO|#|UNIT|BLOCK|BLK|PT|PART|OF|IN)\b|[#.,()]',' ',t); t=re.sub(r'\b(SEC(TION)?|PH(ASE)?|S|SUB(DIVISION)?|ADD(ITION)?|REPLAT|AMENDED|PLAT)\b.*$','',t); t=re.sub(r'\b\w*\d\w*\b',' ',t); t=re.sub(r'\s+',' ',t).strip(); n[t]+=1
    p('names',len(n),n.most_common(40)); p('hendricks sub',C(x[5].upper() for x in S[(2025,'32')]).most_common(12))
def dash(x): return f'{x[0:2]}-{x[2:4]}-{x[4:6]}-{x[6:9]}-{x[9:12]}.{x[12:15]}-{x[15:18]}'
def place():
    import random; random.seed(1)
    for c in('29','32','41'):
        s=q(IN,where=f"county_id='{int(c):02d}' AND dlgf_prop_class_code='510'",outFields='state_parcel_id,prop_add,dlgf_prop_address,prop_city,prop_zip,tax_school,latitude',resultRecordCount='300'); a=[f['attributes'] for f in s.get('features',[])]
        p(c,'statewide',len(a),s.get('error'),'| id shapes',C(re.sub(r'\d','9',str(x['state_parcel_id'])) for x in a).most_common(2),'| address shapes',C(bool(re.match(r'\d',str(x['prop_add']))) for x in a),C(bool(re.match(r'\d',str(x['dlgf_prop_address']))) for x in a),'| school',C(x['tax_school'] for x in a).most_common(3),'| city',C(x['prop_city'] for x in a).most_common(3),'| lat',sum(bool(x['latitude']) for x in a))
        pins=sorted({x[0] for x in S[(2025,c)]+S[(2026,c)] if len(x[0])==18 and not x[4]}); w=random.sample(pins,min(300,len(pins))); got=set(); adr=0
        for i in range(0,len(w),60):
            for sh in (dash,lambda z:z):
                j=q(IN,where='state_parcel_id IN ('+','.join("'"+sh(z)+"'" for z in w[i:i+60])+')',outFields='state_parcel_id,prop_add',resultRecordCount='2000')
                for f in j.get('features',[]):
                    got.add(re.sub(r'\D','',f['attributes']['state_parcel_id'])); adr+=bool(re.match(r'\d',str(f['attributes']['prop_add'])))
        p('   sold lots found on the statewide map',len(got&set(w)),'of',len(w),'with address',adr)
        if c=='29':
            f2={}
            for i in range(0,len(w),60):
                j=q(HAM,where='STPRCLNO_UNFORMATTED IN ('+','.join("'"+z+"'" for z in w[i:i+60])+')',outFields='STPRCLNO_UNFORMATTED,LOCADDRESS,LOCZIP,sq_ft_res,year_built,num_floors')
                for f in j.get('features',[]): f2[f['attributes']['STPRCLNO_UNFORMATTED']]=f['attributes']
                if j.get('error'): p('ham err',j['error'])
            p('   hamilton layer',len(f2),'of',len(w),'size',sum((x['sq_ft_res'] or 0)>300 for x in f2.values()),'year',sum((x['year_built'] or 0)>1800 for x in f2.values()),'floors',C(x['num_floors'] for x in f2.values()).most_common(8),'addr',[re.sub(r'\d','9',str(x['LOCADDRESS'])) for x in list(f2.values())[:4]])
def water():
    j=json.loads(get(NHD+'?f=json')); p('nhd layers',[(l['id'],l['name']) for l in j['layers'] if re.search('water ?bod|area',l['name'],re.I)])
for f in (cors,sales,legal,place,water):
    try: f()
    except Exception as e: p('ERROR',f.__name__,str(e)[:300])
