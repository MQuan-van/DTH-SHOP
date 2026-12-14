import { lazy, useState } from 'react';
import { Link, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { categoryLabel } from '../../../../shared/categories.mjs';
import { formatMoney } from '../../../../shared/domain.mjs';
import ProductEditor, { AdminProductPhoto } from './ProductEditor.jsx';
import { productAiAssetSource } from './aiProductForm.logic.mjs';
import useAdminData from './useAdminData';
import '../presentation21/presentation21.css';

const Product3DEditor21 = lazy(() => import('./presentation21/Product3DEditor21.jsx'));
const empty = { id: '', name: '', category: 'suspension', price: 1, finish: '', description: '',
  accent: '#00c2ff', modelUrl: '', imageUrl: '', vehicleIds: [], active: false, featured: false, assetLicense: '',
  specs: {}, variantGroup: '', availabilityStatus: 'preorder', stockQty: 0, leadTimeDays: 7 };

function ProductList(){const [params,setParams]=useSearchParams(),[search,setSearch]=useState(params.get('q')||'');const query=new URLSearchParams(params),{data,error,reload}=useAdminData(`/admin/studio/products?${query}`),page=Number(params.get('page'))||1;
  const change=(key,value)=>{const next=new URLSearchParams(params);value?next.set(key,value):next.delete(key);if(key!=='page')next.delete('page');setParams(next);};
  return <div className="dth-admin-enter"><header className="dth-admin-heading"><div><span>Catalog</span><h1>Products</h1></div><Link className="dth-admin-primary" to="new">Add product</Link></header><form className="dth-admin-toolbar" onSubmit={e=>{e.preventDefault();change('q',search);}}><label><span className="dth-chat-sr">Search products</span><input placeholder="Search name or product ID" value={search} onChange={e=>setSearch(e.target.value)} maxLength={100}/></label><button className="dth-admin-secondary">Search</button><label><span className="dth-chat-sr">Product visibility</span><select value={params.get('active')||''} onChange={e=>change('active',e.target.value)}><option value="">All products</option><option value="true">Visible</option><option value="false">Hidden</option></select></label></form>{error?<p className="dth-admin-error" role="alert">{error}<button onClick={reload}>Retry</button></p>:!data?<p role="status">Loading products…</p>:<><div className="dth-admin-table-scroll" tabIndex={0} role="region" aria-label="Products table"><table className="dth-admin-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Visibility</th><th><span className="dth-chat-sr">Edit</span></th></tr></thead><tbody>{data.data.map(p=><tr key={p.id}><td><Link className="dth-admin-product-name" to={p.id}><span className="dth-admin-thumb"><AdminProductPhoto key={p.imageUrl} src={p.imageUrl} name={p.name}/></span><span><strong>{p.name}</strong><small>{p.id}</small></span></Link></td><td>{categoryLabel(p.category)}</td><td>{formatMoney(p.price)}</td><td><span className="dth-admin-pill" data-active={p.active}>{p.active?'Visible':'Hidden'}</span></td><td><Link className="dth-admin-secondary" to={p.id}>Edit</Link></td></tr>)}</tbody></table>{!data.data.length&&<p className="dth-chat-empty">No matching products.</p>}</div><div className="dth-admin-pagination"><span>{data.total} products</span><button disabled={page===1} onClick={()=>change('page',String(page-1))}>Previous</button><span>Page {page}</span><button disabled={page*data.pageSize>=data.total} onClick={()=>change('page',String(page+1))}>Next</button></div></>}</div>;
}

function NewProduct() {
  const seed = useLocation().state?.aiProductDraft;
  const assetSource = productAiAssetSource(seed);
  if (seed != null && !assetSource) {
    return <div className="dth-admin-enter">
      <h1>New product</h1>
      <p className="dth-admin-error" role="alert">This export is missing a verified model and image link. Reopen the asset in AI Asset Studio.</p>
      <Link className="dth-admin-secondary" to="/admin/ai-assets">Open AI Asset Studio</Link>
    </div>;
  }
  const initial = assetSource ? {
    ...empty, category: '', price: '', modelUrl: seed.modelUrl, imageUrl: seed.imageUrl, aiAssetSource: assetSource,
    description: 'AI-generated reference model. Review product specifications and vehicle compatibility before saving.',
    assetLicense: 'AI-generated illustration',
  } : empty;
  const key = assetSource ? assetSource.jobId + ':' + assetSource.modelSha256 : 'new';
  return <ProductEditor key={key} initial={initial} isNew assetSource={assetSource} />;
}

function EditProduct() {
  const { id } = useParams();
  const { data, error, reload } = useAdminData('/admin/studio/products/' + encodeURIComponent(id));
  if (error) return <p className="dth-admin-error" role="alert">{error}<button type="button" onClick={reload}>Retry</button></p>;
  if (!data) return <p role="status">Loading product…</p>;
  return <ProductEditor key={id} initial={data.data} assetSource={productAiAssetSource(data.data)} />;
}

export default function Products() {
  return <Routes>
    <Route index element={<ProductList />} />
    <Route path="new" element={<NewProduct />} />
    <Route path=":id/3d" element={<Product3DEditor21 />} />
    <Route path=":id" element={<EditProduct />} />
  </Routes>;
}
