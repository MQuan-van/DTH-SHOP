import { Link, useLocation } from 'react-router-dom';
import { formatMoney } from '../../../../shared/domain.mjs';
import FitmentStatus from '../catalog/fitment/FitmentStatus';
import { SHOP_CONFIG } from '../catalog/catalog.config.mjs';
import { displayPrice, shopReturnFromLocation } from './commerce17.logic.mjs';
import { productHref21 } from '../../../../shared/productPresentation21.mjs';
import BuildAddAction244A from '../discovery174/BuildAddAction244A';
// DTH21.2: same saved orientation and framing as Product Detail.
import ShopCardModel3D from '../presentation21/ConfiguredCard21.jsx';

export default function ShopProductCard({ product, vehicleId, vehicles, onQuickView, onChooseVehicle, eager, motion = false }) {
  const location = useLocation();
  const fromShop = shopReturnFromLocation(location);
  const href = productHref21(product);
  const category = SHOP_CONFIG.categories.find(c => c.id === product.category)?.label || 'Part';
  const price = displayPrice(product);
  return <article className="ux17-card" data-motion={motion ? 'on' : 'off'} aria-label={product.name}>
    <div className="ux17-card-media">
      {href && <Link to={href} state={{ fromShop }} className="ux17-image-link" aria-label={`View details for ${product.name}`} />}
      <ShopCardModel3D
        key={`${product.id}:${product.modelUrl}`}
        product={product}
        eager={eager}
        motion={motion}
      />
      <button type="button" className="ux17-quick" aria-label={`Quick view ${product.name}`}
        onClick={event => onQuickView(product.id, event.currentTarget)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5M7.5 10.5h6m-3-3v6" /></svg>
        <span>Quick view</span>
      </button>
    </div>
    <div className="ux17-card-body">
      <span className="ux17-category">{category}</span>
      <h3>{href ? <Link to={href} state={{ fromShop }}>{product.name}</Link> : product.name}</h3>
      {product.finish && <p className="ux17-finish">{product.finish}</p>}
      <p className="ux17-card-price"><strong>{price === null ? 'Price unavailable' : formatMoney(price)}</strong></p>
      <div className="ux17-fit"><FitmentStatus compact concise product={product} vehicleId={vehicleId} vehicles={vehicles} /></div>
      <div className="ux17-card-actions">
        {href ? <Link to={href} state={{ fromShop }} className="ux17-card-details">Details</Link> : <span className="ux17-card-details" aria-disabled="true">Details unavailable</span>}
        <BuildAddAction244A product={product} fromShop={fromShop} onChooseVehicle={onChooseVehicle} className="ux17-card-build" />
      </div>
    </div>
  </article>;
}
