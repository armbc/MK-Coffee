/**
 * 迈科咖啡 · 分享工具
 * 统一管理「转发给朋友」（onShareAppMessage）与「分享到朋友圈」（onShareTimeline）
 * 的标题、路径与图片。
 *
 * 说明：
 * - 页面必须显式定义 onShareAppMessage，右上角「...」菜单才允许转发给朋友；
 * - 朋友圈分享还需定义 onShareTimeline 并调用 wx.showShareMenu 开启菜单
 *   （基础库 2.11.3+，项目最低 2.18.0）；
 * - 购物车/订单/我的/优惠券/地址/协议等私有页面只开启「转发给朋友」并指向首页
 *   （朋友圈只能分享当前页面，会把他人带入需登录的私有页面，因此不开放）。
 *
 * 用法：
 *   const share = require('../../utils/share')
 *   Page({
 *     onLoad() { share.enableShareMenu() },
 *     onShareAppMessage: share.toIndex,
 *     onShareTimeline: share.timelineIndex,
 *   })
 */
const DEFAULT_TITLE = '迈科咖啡 · 手工烘焙咖啡豆'
// 分享卡片专用封面：5:4（500×400），内容居中，适配微信卡片 5:4 居中裁剪
const DEFAULT_IMAGE = '/images/share-cover.png'
const INDEX_PATH = '/pages/index/index'

/** 开启当前页面的分享菜单：withTimeline 为 false 时仅开启「转发给朋友」 */
function enableShareMenu(withTimeline) {
  wx.showShareMenu({
    menus: withTimeline === false
      ? ['shareAppMessage']
      : ['shareAppMessage', 'shareTimeline'],
  })
}

/** 转发给朋友：首页（公共入口，私有页面也回退到这里） */
function toIndex() {
  return {
    title: DEFAULT_TITLE,
    path: INDEX_PATH,
    imageUrl: DEFAULT_IMAGE,
  }
}

/** 分享到朋友圈：首页 */
function timelineIndex() {
  return {
    title: DEFAULT_TITLE,
    query: '',
    imageUrl: DEFAULT_IMAGE,
  }
}

/** 商品页转发给朋友：标题带商品名与价格，图片为空回退占位图 */
function productShare(product, id) {
  const pid = (product && product.id) || id
  if (!product || !product.name) {
    return {
      title: DEFAULT_TITLE,
      path: pid ? `/pages/product/product?id=${pid}` : INDEX_PATH,
      imageUrl: DEFAULT_IMAGE,
    }
  }
  const price = product.price !== undefined && product.price !== null
    ? `¥${Number(product.price).toFixed(2)}`
    : ''
  return {
    title: price ? `${product.name} ${price} · 迈科咖啡` : `${product.name} · 迈科咖啡`,
    path: `/pages/product/product?id=${pid}`,
    imageUrl: product.image || DEFAULT_IMAGE,
  }
}

/** 商品页分享到朋友圈：朋友圈回调只认 query，不带 path */
function timelineProduct(product, id) {
  const pid = (product && product.id) || id
  const base = productShare(product, id)
  return {
    title: base.title,
    query: pid ? `id=${pid}` : '',
    imageUrl: base.imageUrl,
  }
}

/** 门店页转发给朋友 */
function storeShare() {
  return {
    title: '迈科咖啡 · 门店信息',
    path: '/pages/store/store',
    imageUrl: DEFAULT_IMAGE,
  }
}

/** 门店页分享到朋友圈 */
function timelineStore() {
  return {
    title: '迈科咖啡 · 门店信息',
    query: '',
    imageUrl: DEFAULT_IMAGE,
  }
}

module.exports = {
  DEFAULT_TITLE,
  DEFAULT_IMAGE,
  enableShareMenu,
  toIndex,
  timelineIndex,
  productShare,
  timelineProduct,
  storeShare,
  timelineStore,
}
