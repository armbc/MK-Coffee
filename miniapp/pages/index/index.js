import api from '../../utils/api'
const app = getApp()
const swipe = require('../../utils/swipe-tab').bind('/pages/index/index')

const agreement = require('../../utils/agreement')
const share = require('../../utils/share')

Page({
  /** 转发给朋友 / 分享到朋友圈：首页 */
  onShareAppMessage: share.toIndex,
  onShareTimeline: share.timelineIndex,

  onSwipeStart: swipe.onSwipeStart,
  onSwipeEnd: swipe.onSwipeEnd,
  data: {
    banners: [
      { id: 1, image: '/images/banner-placeholder.png', title: '迈科臻选 · 手工烘焙咖啡豆' },
      { id: 2, image: '/images/banner-placeholder.png', title: '新用户首单享 9 折优惠' },
    ],
    categories: [],
    products: [],
    activeCategory: 0,
    loading: true,
    /** 协议同意状态：未同意时底部显示提示条（登录时会再次强制确认） */
    agreed: true,
    /** 响应式 */
    gridCols: 2,
    maxWidth: 0,
    cardGap: 20,
  },

  onLoad() {
    const dev = app.globalData.device
    if (dev) {
      const cols = dev.gridCols || 2
      this.setData({
        gridCols: cols,
        maxWidth: dev.maxWidth || 0,
        cardGap: cols >= 4 ? 24 : 20,
      })
    }
    this.setData({ agreed: agreement.isAccepted() })
    this.refreshData()
  },

  onShow() {
    share.enableShareMenu()
    // 兜底：列表为空（如冷启动时携带过期 token 请求 401 失败）且当前没有进行中的请求时重新拉取
    if (this.data.products.length === 0 && !this._fetching) {
      this.refreshData()
    }
  },

  /** 下拉刷新：重新拉取分类与当前分类下的商品 */
  onPullDownRefresh() {
    const done = () => wx.stopPullDownRefresh()
    this.refreshData().then(done, done)
  },

  /** 拉取分类 + 当前分类的商品 */
  refreshData() {
    return Promise.all([
      this.fetchCategories(),
      this.fetchProducts(this.data.activeCategory || null),
    ])
  },

  /** 底部提示条：「同意」即记录同意状态（正式的同意校验在登录前） */
  onAgreeBar() {
    agreement.accept()
    this.setData({ agreed: true })
  },

  goUserAgreement() {
    wx.navigateTo({ url: '/pages/agreement/agreement?type=user' })
  },

  goPrivacyPolicy() {
    wx.navigateTo({ url: '/pages/agreement/agreement?type=privacy' })
  },

  fetchCategories() {
    return api.get('/categories/').then(data => {
      const cats = data.results || data
      this.setData({ categories: [{ id: 0, name: '全部' }, ...cats] })
    })
      .catch(() => {})
  },

  fetchProducts(categoryId, retried) {
    const params = categoryId ? { category: categoryId } : {}
    // 请求序号：快速切换分类时只采用最后一次请求的结果
    const seq = (this._reqSeq = (this._reqSeq || 0) + 1)
    this._fetching = true
    return api.get('/products/', params).then(data => {
      if (seq !== this._reqSeq) return []
      this._fetching = false
      const list = data.results || data
      this.setData({ products: list, loading: false })
      return list
    })
      .catch(err => {
        if (seq !== this._reqSeq) return []
        // 非 401 的失败（网络抖动等）延迟后重试一次，避免直接落在「暂无商品」
        if (!retried && (!err || err.code !== 401)) {
          return new Promise(resolve => setTimeout(resolve, 800))
            .then(() => {
              // 延迟期间若已切换分类或重新拉取，放弃本次重试
              if (seq !== this._reqSeq) return []
              return this.fetchProducts(categoryId, true)
            })
        }
        this._fetching = false
        this.setData({ loading: false })
        return []
      })
  },

  onCategoryTap(e) {
    // 用 index 取值，避免鸿蒙上 dataset 数字类型兼容问题
    const index = e.currentTarget.dataset.index
    if (index === undefined) return
    const cat = this.data.categories[index]
    if (!cat) return
    const id = Number(cat.id) || 0
    console.log('[分类点击]', cat.name, 'id=', id)
    this.setData({ activeCategory: id })
    this.fetchProducts(id || null)
  },

  onProductTap(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: `/pages/product/product?id=${id}` })
  },

  /** 图片加载失败 → 该商品回退占位图 */
  onImageError(e) {
    const idx = e.currentTarget.dataset.index
    if (idx === undefined) return
    this.setData({ [`products[${idx}].image`]: '' })
  },
})
