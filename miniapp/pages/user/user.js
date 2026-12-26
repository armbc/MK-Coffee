import api from '../../utils/api'
const app = getApp()
const swipe = require('../../utils/swipe-tab').bind('/pages/user/user')
const agreement = require('../../utils/agreement')
const share = require('../../utils/share')

Page({
  onSwipeStart: swipe.onSwipeStart,
  onSwipeEnd: swipe.onSwipeEnd,
  /** 转发给朋友：个人中心为私有页面，统一指向首页 */
  onShareAppMessage: share.toIndex,
  data: {
    loggedIn: false,
    userInfo: null,
    maxWidth: 0,
    /** 编辑资料弹窗 */
    showEdit: false,
    /** 协议确认弹窗（登录前） */
    showAgreementModal: false,
    editNickname: '',
    editAvatar: '',
    saving: false,
  },

  onShow() {
    share.enableShareMenu(false)
    const dev = app.globalData.device
    if (dev) this.setData({ maxWidth: dev.maxWidth || 0 })
    this.checkLogin()
  },

  checkLogin() {
    const token = app.globalData.token
    this.setData({ loggedIn: !!token, userInfo: app.globalData.userInfo || null })
  },

  doLogin() {
    // 微信审核要求（常见拒绝情形 3.4）：收集用户信息前须取得协议同意
    if (!agreement.isAccepted()) {
      this.setData({ showAgreementModal: true })
      return
    }
    this._login()
  },

  /** 协议弹窗：同意后继续登录 */
  onAgreeModal() {
    agreement.accept()
    this.setData({ showAgreementModal: false })
    this._login()
  },

  onDisagreeModal() {
    this.setData({ showAgreementModal: false })
    wx.showToast({ title: '需同意协议后才能登录', icon: 'none' })
  },

  /** 实际登录（wx.login → 后端换 JWT） */
  _login() {
    wx.showLoading({ title: '登录中...', mask: true })
    app.wxLogin().then(user => {
      wx.hideLoading()
      this.setData({ loggedIn: true, userInfo: user })
      wx.showToast({ title: '登录成功', icon: 'success' })
    }).catch(err => {
      wx.hideLoading()
      wx.showToast({ title: err.msg || '登录失败', icon: 'none' })
    })
  },

  doLogout() {
    wx.showModal({
      title: '确认退出', content: '退出后需要重新登录',
      success: (res) => {
        if (res.confirm) {
          app.globalData.token = ''
          app.globalData.userInfo = null
          wx.removeStorageSync('token')
          wx.removeStorageSync('refresh')
          this.setData({ loggedIn: false, userInfo: null })
        }
      },
    })
  },

  goOrders() { wx.switchTab({ url: '/pages/order/order' }) },
  goAddress() { wx.navigateTo({ url: '/pages/addresses/addresses' }) },
  goCoupons() { wx.navigateTo({ url: '/pages/coupons/coupons' }) },
  goUserAgreement() { wx.navigateTo({ url: '/pages/agreement/agreement?type=user' }) },
  goPrivacyPolicy() { wx.navigateTo({ url: '/pages/agreement/agreement?type=privacy' }) },
  // goStore() { wx.navigateTo({ url: '/pages/store/store' }) }, // 门店导航：暂未设立对外门店，入口已注释隐藏

  // ---- 编辑资料 ----

  openEdit() {
    const u = this.data.userInfo || {}
    this.setData({
      showEdit: true,
      editNickname: u.nickname || '',
      editAvatar: u.avatar || '',
      saving: false, // 重置，避免上次保存卡死导致按钮失效
    })
  },

  closeEdit() {
    // 取消不依赖 saving：保存中关闭弹窗也允许（保存结果会异步刷新）
    this.setData({ showEdit: false, saving: false })
  },

  noop() {},

  /** 选择头像（微信返回本地临时路径） */
  onChooseAvatar(e) {
    const avatarUrl = e.detail && e.detail.avatarUrl
    console.log('[头像] chooseavatar 事件触发, avatarUrl =', avatarUrl)
    if (avatarUrl) {
      this.setData({ editAvatar: avatarUrl })
    }
  },

  onNicknameInput(e) {
    this.setData({ editNickname: e.detail.value })
  },

  /** 保存资料：昵称 POST 更新；头像上传 */
  saveProfile() {
    if (this.data.saving) return
    const nickname = (this.data.editNickname || '').trim()
    if (!nickname) {
      wx.showToast({ title: '请输入昵称', icon: 'none' })
      return
    }
    this.setData({ saving: true })

    const u = this.data.userInfo || {}
    const tasks = []
    if (nickname !== (u.nickname || '')) {
      tasks.push(api.post('/user/me/update/', { nickname }))
    }
    if (this.data.editAvatar && this.data.editAvatar !== (u.avatar || '')) {
      tasks.push(this._uploadAvatar(this.data.editAvatar))
    }
    if (tasks.length === 0) {
      this.setData({ saving: false, showEdit: false })
      return
    }
    Promise.all(tasks)
      .then(() => {
        wx.showToast({ title: '已保存', icon: 'success' })
        this.setData({ saving: false, showEdit: false })
        this._refreshProfile()
      })
      .catch(() => {
        this.setData({ saving: false })
        wx.showToast({ title: '保存失败，请重试', icon: 'none' })
      })
  },

  /** 上传头像文件到服务器 */
  _uploadAvatar(filePath) {
    const app = getApp()
    const token = wx.getStorageSync('token')
    return new Promise((resolve, reject) => {
      wx.uploadFile({
        url: `${app.globalData.apiBase}/user/me/avatar/`,
        filePath,
        name: 'avatar',
        header: { Authorization: `Bearer ${token}` },
        success: (res) => {
          try {
            const data = JSON.parse(res.data)
            if (data.code === 0) resolve(data.data)
            else reject(data)
          } catch (e) { reject(e) }
        },
        fail: reject,
      })
    })
  },

  /** 保存后重新拉取用户信息（更新页面 + 全局） */
  _refreshProfile() {
    const app = getApp()
    const token = wx.getStorageSync('token')
    wx.request({
      url: `${app.globalData.apiBase}/user/me/`,
      method: 'GET',
      header: { Authorization: `Bearer ${token}` },
      success: (res) => {
        if (res.data && res.data.code === 0 && res.data.data) {
          const user = res.data.data
          this.setData({ userInfo: user })
          app.globalData.userInfo = user
          wx.setStorageSync('userInfo', user)
        }
      },
    })
  },
})
