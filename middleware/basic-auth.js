module.exports = (req, res, next) => {
  console.log(process.env.CHARGEBEE_WEBHOOK_SECRET)
  const auth = {login: 'chargebee', password: process.env.CHARGEBEE_WEBHOOK_SECRET || 'testpassword'} // change this

  const b64auth = (req.headers.authorization || '').split(' ')[1] || ''
  const [login, password] = Buffer.from(b64auth, 'base64').toString().split(':')

  if (login && password && login === auth.login && password === auth.password) {
    return next()
  }
  res.status(401).send('Authentication required.')
}