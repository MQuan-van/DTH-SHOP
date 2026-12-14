import { nvxVehicleQuery } from '../../../shared/nvx.mjs';
import { Product as StoreProduct, Vehicle as StoreVehicle, Order, User } from '../models.mjs';
import { Conversation } from '../support/models.mjs';
import { InputError, validateProduct } from '../../../shared/domain.mjs';
import { pageNumber, searchText, literalPattern } from '../../../shared/support.mjs';
import { validateDemoOrderTransition } from '../../../shared/order-status.mjs';
import { commerceView } from '../order-payments/service.mjs';
import { aiProductRecordId, findLinkedShopProducts, sameAiAssetSource, usesAiProductAssets, verifyAiProductDraft } from '../ai-assets/aiProducts.export.mjs';
const route = fn => (req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const orderView = o => ({id:o.id,lines:o.lines,total:o.total,subtotal:o.subtotal,delivery:o.delivery,currency:o.currency,
  createdAt:o.createdAt,updatedAt:o.updatedAt,status:o.status,paymentStatus:o.paymentStatus,demoOnly:o.demoOnly===true,
  checkout:o.checkout||null,...(o.commerce&&{commerce:commerceView(o)})});
function productRecord(body, previous, vehicles) {
  const clean=validateProduct({...previous,...body},vehicles);
  const text=(value,max,fallback)=>typeof value==='string' && value.length<=max?value.trim():fallback;
  if(body.accent!==undefined && !/^#[a-f0-9]{6}$/i.test(body.accent))throw new InputError('Use a six-digit hex accent colour.');
  if(body.assetLicense!==undefined && (typeof body.assetLicense!=='string'||body.assetLicense.length>500))throw new InputError('Asset provenance must be at most 500 characters.');
  const specs=body.specs ?? previous?.specs ?? {'Asset purpose':'Demonstration only'};
  if(!specs || typeof specs!=='object'||Array.isArray(specs)||Object.keys(specs).length>30||Object.entries(specs).some(([k,v])=>['__proto__','prototype','constructor'].includes(k)||!k.trim()||k.length>80||typeof v!=='string'||v.length>500))throw new InputError('Use up to 30 text specification fields.');
  return {...clean,accent:body.accent||previous?.accent||'#00c2ff',featured:body.featured===undefined?!!previous?.featured:body.featured===true,
    specs,assetLicense:text(body.assetLicense,500,previous?.assetLicense||'Provenance not provided')};
}
export function protectAiProductEdit(body, record, previous) {
  const hasPreviousLink = previous && (previous.aiAssetSource || usesAiProductAssets(previous));
  if (hasPreviousLink) {
    if (record.modelUrl !== previous.modelUrl || record.imageUrl !== previous.imageUrl ||
        body.aiAssetSource !== undefined && !sameAiAssetSource(body.aiAssetSource, previous.aiAssetSource)) {
      throw new InputError('These assets belong to a linked AI job. Open the product from AI Asset Studio to manage its assets.', 409);
    }
  } else if (body.aiAssetSource !== undefined || usesAiProductAssets(record)) {
    throw new InputError('Open the reviewed product draft in AI Asset Studio to link these assets.', 409);
  }
}
export function installAdmin(router,{authenticated,admin,writeLimit,Product=StoreProduct,Vehicle=StoreVehicle,aiAssetService,productAssetRoot}) {
  const guard=[authenticated,admin];
  router.get('/admin/studio/overview',...guard,route(async(req,res)=>{
    const [products,active,vehicles,orders,openChats]=await Promise.all([Product.countDocuments(),Product.countDocuments({active:true}),Vehicle.countDocuments(nvxVehicleQuery()),Order.countDocuments(),Conversation.countDocuments({status:'open'})]);
    res.json({data:{products,active,vehicles,orders,openChats}});
  }));
  router.get('/admin/studio/products',...guard,route(async(req,res)=>{
    const q=searchText(req.query.q),page=pageNumber(req.query.page),query={};
    if(q)query.$or=[{name:{$regex:literalPattern(q),$options:'i'}},{id:{$regex:literalPattern(q),$options:'i'}}];
    if(req.query.active){if(!['true','false'].includes(req.query.active))throw new InputError('Invalid visibility.');query.active=req.query.active==='true';}
    const [data,total]=await Promise.all([Product.find(query).sort({name:1,id:1}).skip((page-1)*12).limit(12).select('-_id -__v').lean(),Product.countDocuments(query)]);
    res.json({data,total,page,pageSize:12});
  }));
  router.get('/admin/studio/products/:id',...guard,route(async(req,res)=>{
    const data=await Product.findOne({id:req.params.id}).select('-_id -__v +aiAssetSource').lean();if(!data)throw new InputError('Product not found.',404);res.json({data});
  }));
  router.post('/admin/studio/products',...guard,writeLimit,route(async(req,res)=>{
    const record=productRecord(req.body,null,await Vehicle.find(nvxVehicleQuery()).lean());
    if (req.body.aiAssetSource !== undefined || usesAiProductAssets(record)) {
      if (typeof req.body.active !== 'boolean') throw new InputError('Review the product visibility before saving.');
      let source;
      try {
        source = await verifyAiProductDraft(aiAssetService, { ...record, aiAssetSource: req.body.aiAssetSource }, productAssetRoot);
      } catch (error) {
        if (error.status) throw new InputError(error.message, error.status);
        throw error;
      }
      const links = await findLinkedShopProducts(aiAssetService, Product, productAssetRoot, [{ id: source.jobId }]);
      const link = links.get(source.jobId);
      if (link?.shopProductConflict) throw new InputError(link.shopProductConflict, 409);
      if (link?.shopProduct) throw new InputError('This AI asset already has a product. Open the linked product in AI Asset Studio.',409);
      record.aiAssetSource = source;
      record._id = aiProductRecordId(source.jobId);
    }
    if(await Product.exists({$or:[{id:record.id},{slug:record.slug}]}))throw new InputError('This product ID is already in use.',409);
    let saved;
    try { saved=await Product.create(record); }
    catch (error) {
      if (error.code === 11000 && record.aiAssetSource) throw new InputError('This AI asset or product ID was already saved. Reopen the linked product before continuing.',409);
      throw error;
    }
    const data=saved.toObject();delete data._id;delete data.__v;res.status(201).json({data});
  }));
  router.put('/admin/studio/products/:id',...guard,writeLimit,route(async(req,res)=>{
    const previous=await Product.findOne({id:req.params.id}).select('+aiAssetSource').lean();if(!previous)throw new InputError('Product not found.',404);
    if(req.body.id!==previous.id)throw new InputError('The product ID cannot be changed.');
    if(typeof req.body.expectedUpdatedAt!=='string'||req.body.expectedUpdatedAt!==previous.updatedAt.toISOString())throw new InputError('This product changed elsewhere. Reload it before saving.',409);
    const record=productRecord(req.body,previous,await Vehicle.find(nvxVehicleQuery()).lean());
    protectAiProductEdit(req.body, record, previous);
    const data=await Product.findOneAndUpdate({id:previous.id,updatedAt:previous.updatedAt},{$set:record},{new:true,runValidators:true}).select('-_id -__v +aiAssetSource').lean();
    if(!data)throw new InputError('Another editor saved first. Reload the product.',409);res.json({data});
  }));
  router.get('/admin/studio/vehicles',...guard,route(async(req,res)=>{
    const vehicles=await Vehicle.find(nvxVehicleQuery()).sort({make:1,model:1}).select('-_id -__v').lean();
    const data=await Promise.all(vehicles.map(async v=>({...v,products:await Product.countDocuments({vehicleIds:v.id})})));res.json({data});
  }));
  router.get('/admin/studio/orders',...guard,route(async(req,res)=>{
    const q=searchText(req.query.q),page=pageNumber(req.query.page),query=q?{$or:[{id:{$regex:literalPattern(q),$options:'i'}},{'lines.name':{$regex:literalPattern(q),$options:'i'}}]}:{};
    const [rows,total]=await Promise.all([Order.find(query).sort({createdAt:-1,_id:-1}).skip((page-1)*15).limit(15).lean(),Order.countDocuments(query)]);
    res.json({data:rows.map(orderView),total,page,pageSize:15});
  }));
  router.get('/admin/studio/orders/:id',...guard,route(async(req,res)=>{
    const order=await Order.findOne({id:req.params.id}).lean();if(!order)throw new InputError('Order not found.',404);
    const user=await User.findById(order.userId).select('email').lean();res.json({data:{...orderView(order),customerEmail:user?.email||'Deleted account'}});
  }));
  router.put('/admin/studio/orders/:id/status',...guard,writeLimit,route(async(req,res)=>{
    const {expectedStatus,status}=validateDemoOrderTransition(req.body);
    const order=await Order.findOne({id:req.params.id}).lean();
    if(!order)throw new InputError('Order not found.',404);
    if(order.demoOnly!==true)throw new InputError('Only explicitly simulated orders can be updated here.',409);
    if(order.commerce?.schemaVersion===2)throw new InputError('Use the audited walk-in installation actions for a deposit order.',409);
    if(order.status!==expectedStatus)throw new InputError('This order changed elsewhere. Reload it before updating.',409);
    // A single status CAS prevents two editors from skipping or overwriting an
    // intervening transition. Commercial snapshots and payment are immutable.
    const updated=await Order.findOneAndUpdate({id:order.id,status:expectedStatus,demoOnly:true},
      {$set:{status}},{new:true,runValidators:true}).lean();
    if(!updated)throw new InputError('Another editor updated this order. Reload it before continuing.',409);
    const user=await User.findById(updated.userId).select('email').lean();
    res.json({data:{...orderView(updated),customerEmail:user?.email||'Deleted account'}});
  }));
}
