# Three more counties: how complete the state's sales are, and which public map layers hold facts about houses.
# Prints counts and field names only: no addresses, no owners.
import urllib.request, zipfile, io, csv, collections, re, json, time, concurrent.futures as cf
csv.field_size_limit(10**9)
p=lambda *a: print('[OUT]',*a,flush=True)
UA={'User-Agent':'Mozilla/5.0 (weekly sales data for deal-breaker)'}
def get(u,t=60,n=3):
    for k in range(n):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=t).read()
        except Exception as e: err=e; time.sleep(2)
    raise err
def J(u,t=45):
    try: return json.loads(get(u,t,2))
    except Exception as e: return {'error':str(e)[:100]}
W=re.compile(r'YEAR_?B|YR_?B|BUILT|STOR(Y|IES)|BASEM|BSMT|GARAGE|BEDR|BATH|DWELL|LIV|SQ_?FT|SQUARE|FINISH|GLA|HEATED',re.I)
def scan(R,folders=None,skip=('NonPublic','Highway','ImageServices','Locators','POSSE','Utilities')):
    root=J(R+'?f=json'); p('##',R,root.get('error'),root.get('folders'))
    sv=[(s['name'],s['type']) for s in root.get('services',[])]
    for f in root.get('folders') or []:
        if f in skip: continue
        j=J(R+'/'+f+'?f=json'); sv+=[(s['name'],s['type']) for s in j.get('services',[])]
        if j.get('error'): p('  folder',f,j['error'])
    sv=[s for s in sv if s[1] in('MapServer','FeatureServer')]
    names=sorted({n for n,t in sv}); p('  services',len(names),names[:150])
    def lay(x):
        j=J(f'{R}/{x[0]}/{x[1]}/layers?f=json'); out=[]
        for l in (j.get('layers') or [])+(j.get('tables') or []):
            f=[q['name'] for q in l.get('fields') or [] if W.search(q['name'])]
            if f or re.search('pond|lake|water ?bod|hydro|subdiv',l['name'],re.I): out.append((x[0]+'/'+x[1],l['id'],l['name'],l.get('type'),f[:16]))
        if j.get('error'): out.append((x[0],x[1],'ERR',str(j['error'])[:80]))
        return out
    seen=set()
    with cf.ThreadPoolExecutor(5) as ex:
        for r in ex.map(lay,sv):
            for q in r:
                k=str(q[2:])
                if k not in seen: seen.add(k); p('  ',*q)
def sales():
    for y in (2026,2025):
        z=zipfile.ZipFile(io.BytesIO(get(f'https://www.stats.indiana.edu/sdfdata/SDF_{y}.zip',600)))
        def rows(n):
            h=z.open(n).read(4); enc='utf-16' if h[:2] in (b'\xff\xfe',b'\xfe\xff') else 'utf-8-sig'
            return csv.DictReader(io.TextIOWrapper(z.open(n),encoding=enc,errors='replace',newline=''),delimiter='\t')
        cl={}
        for r in rows('SALEPARCEL.txt'):
            if r['SDF_ID'][:4] in('C29-','C32-','C41-'): cl[r['SDF_ID']]=(r['P2_6_Prop_Class_Code'],bool(r['A1_Subdiv_Name'].strip()),len(re.sub(r'\D','',r['P2_1_Parcel_Num_Verified'] or r['A1_Parcel_Number'])))
        m=collections.defaultdict(collections.Counter); ok=collections.defaultdict(collections.Counter)
        for r in rows('SALEDISC.txt'):
            c=r['County_ID'].zfill(2)
            if c in('29','32','41'):
                k=(r['C7_Conveyance_Date'] or r['P2_13_Date_Sale'])[:7]; m[c][k]+=1; q=cl.get(r['SDF_ID'],('','',0))
                if q[0][:2]=='51' and r['P2_16_Valid_Trending']=='Y': ok[c][k]+=1; ok[c]['sub']+=q[1]; ok[c]['pin18']+=q[2]==18; ok[c]['all']+=1; ok[c]['dom']+=float(r['C8_Market_Days'] or 0)>0
        for c in m: p(y,c,'all',{k:v for k,v in sorted(m[c].items()) if k[:4]==str(y)}); p('   houses',{k:v for k,v in sorted(ok[c].items()) if k[:4]==str(y) or k in('sub','pin18','all','dom')})
def part(f,*a):
    try: f(*a)
    except Exception as e: p('ERROR',f.__name__,a,str(e)[:200])

def fields(u):
    j=J(u+'?f=json'); p('##',u.split('/services/')[-1],j.get('error'),'|',j.get('name'),j.get('maxRecordCount'),'|',re.sub('<[^>]+>','',str(j.get('description') or ''))[:400],'|',j.get('copyrightText')); p('   ',[(f['name'],f['type'][13:16]) for f in j.get('fields') or [] if not re.search('own|mail|deed|name1|name2|taxpay|bill',f['name'],re.I)]); p('    left out',[f['name'] for f in j.get('fields') or [] if re.search('own|mail|deed|name1|name2|taxpay|bill',f['name'],re.I)])
def ham():
    R='https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/'
    for u in ('HamCoParcelsPublic/MapServer/0','HamCoParcelLabels/MapServer/0','HamCoSubdivisions/FeatureServer/0','HamCoHydro/FeatureServer/17','HamCoHydro/FeatureServer/16'): fields(R+u)
    j=J(R+'HamCoParcelsPublic/MapServer?f=json'); p('about',re.sub('<[^>]+>','',str(j.get('serviceDescription'))+' | '+str(j.get('description'))+' | '+str(j.get('copyrightText'))+' | '+str(j.get('documentInfo')))[:900])
    for w in ('1=1','sq_ft_res>0','year_built>1800'):
        p('rows',w,J(R+'HamCoParcelsPublic/MapServer/0/query?returnCountOnly=true&f=json&where='+urllib.request.quote(w)))
def agol():
    for q in ('"Johnson County" Indiana parcels','Greenwood Indiana parcels','"Hendricks County" Indiana parcels','Plainfield Indiana parcels','Avon Indiana parcels','Brownsburg Indiana parcels','Franklin Indiana parcels Johnson County'):
        j=J('https://www.arcgis.com/sharing/rest/search?f=json&num=40&q='+urllib.request.quote(q+' AND (type:"Feature Service" OR type:"Map Service")'))
        for r in j.get('results',[]):
            p('  AGOL',q,'|',r['title'][:70],'|',r['owner'],'|',time.strftime('%Y-%m',time.gmtime(r['modified']/1000)),'|',r.get('url'))
def nsi():
    for n,f in (('Johnson','18081'),('Hendricks','18063'),('Hamilton','18057'),('Marion','18097')):
        t=time.time(); b=get('https://nsi.sec.usace.army.mil/nsiapi/structures?fips='+f,900,2); j=json.loads(b); F=j['features']; r=[x['properties'] for x in F if str(x['properties'].get('occtype','')).startswith('RES1')]
        p('NSI',n,len(b)//10**6,'MB',round(time.time()-t),'s structures',len(F),'houses',len(r),sorted(F[0]['properties'])); 
        for k in ('source','found_type','num_story','occtype','bldgtype','st_damcat'): p('   ',k,collections.Counter(str(x.get(k)) for x in r).most_common(9))
        q=sorted(float(x.get('sqft') or 0) for x in r); p('    sqft',[round(q[int(len(q)*z)]) for z in (.05,.25,.5,.75,.95)],'yr',collections.Counter((x.get('med_yr_blt') or 0)//10*10 for x in r).most_common(9))
def flags():
    z=zipfile.ZipFile(io.BytesIO(get('https://www.stats.indiana.edu/sdfdata/SDF_2026.zip',600)))
    def rows(n):
        h=z.open(n).read(4); enc='utf-16' if h[:2] in (b'\xff\xfe',b'\xfe\xff') else 'utf-8-sig'
        return csv.DictReader(io.TextIOWrapper(z.open(n),encoding=enc,errors='replace',newline=''),delimiter='\t')
    cl={r['SDF_ID']:r for r in rows('SALEPARCEL.txt') if r['SDF_ID'][:4] in('C29-','C32-','C41-')}
    C=collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    for r in rows('SALEDISC.txt'):
        c=r['County_ID'].zfill(2)
        if c not in('29','32','41'): continue
        q=cl.get(r['SDF_ID']); C[c]['class'][q['P2_6_Prop_Class_Code'] if q else None]+=1
        if q and q['P2_6_Prop_Class_Code'][:2]=='51' or q and not q['P2_6_Prop_Class_Code'].strip():
            for k in ('P2_16_Valid_Trending','P2_17_Validation_Complete','B1_Valuable_Consider','C9_Num_Parcels','C10_Residential_Property','B3_Vacant_Land'): C[c][k][r[k]]+=1
            C[c]['valid/complete'][r['P2_16_Valid_Trending']+'/'+r['P2_17_Validation_Complete']]+=1; C[c]['street no'][bool(re.match(r'\d',q['A5_Street1'].strip()))]+=1; C[c]['price'][float(r['E1_Sales_Price'] or 0)>1500000]+=1
    for c in C:
        for k,v in C[c].items(): p(c,k,v.most_common(8))
for f in (ham,flags,nsi,agol): part(f)
