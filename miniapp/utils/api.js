/**
 * 迈科咖啡 · API 请求封装
 * 统一处理 token 注入、错误拦截、Promise 包装
 */
const app = getApp()

/** 401 时并发请求共用同一次静默重登，避免重复 wx.login */
let reloginPromise = null

/** 清理登录态 */
function clearLoginState() {
  app.globalData.token = null
  app.globalData.userInfo = null
  wx.removeStorageSync('token')
  wx.removeStorageSync('userInfo')
}

/**
 * 静默重新登录：成功得到新的 access token，失败返回 false（不弹提示）
 * 说明：access token 只有 1 小时有效期，过期后即使公开接口（AllowAny）
 * 也会被 DRF 的 JWT 认证直接拒绝（401），因此需要换新 token 后重试。
 */
function relogin() {
  if (!reloginPromise) {
    reloginPromise = app.wxLogin()
      .then(() => true)
      .catch(() => false)
      .then(ok => {
        reloginPromise = null
        return ok
      })
  }
  return reloginPromise
}

const request = (url, options = {}, retried = false) => {
  const token = app.globalData.token

  return new Promise((resolve, reject) => {
    wx.request({
      url: `${app.globalData.apiBase}${url}`,
      method: options.method || 'GET',
      data: options.data || {},
      header: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.header,
      },
      success(res) {
        const { statusCode, data } = res

        // 401 → token 失效
        if (statusCode === 401) {
          // 原本带了 token：先静默重登，换新 token 后重试一次原请求；
          // 重登失败（如未同意协议）则清掉登录态，按匿名请求重试一次，
          // 公开接口（商品/分类）仍能正常访问，需登录接口会再次 401 并 reject
          if (token && !retried) {
            relogin().then(ok => {
              if (!ok) clearLoginState()
              resolve(request(url, options, true))
            })
            return
          }
          clearLoginState()
          reject({ code: 401, msg: '未授权' })
          return
        }

        // 后端统一格式 { code, data, msg }
        if (data && data.code === 0) {
          resolve(data.data)
        } else {
          wx.showToast({ title: data.msg || '请求失败', icon: 'none' })
          reject(data)
        }
      },
      fail(err) {
        wx.showToast({ title: '网络异常', icon: 'none' })
        reject({ code: -1, msg: '网络异常', err })
      },
    })
  })
}

/** 快捷方法 */
const api = {
  get: (url, data) => request(url, { method: 'GET', data }),
  post: (url, data) => request(url, { method: 'POST', data }),
  put: (url, data) => request(url, { method: 'PUT', data }),
  del: (url, data) => request(url, { method: 'DELETE', data }),
}

export default api
