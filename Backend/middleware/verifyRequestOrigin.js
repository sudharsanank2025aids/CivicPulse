const configuredOrigin = () => {
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173'
  return new URL(clientUrl).origin
}

const verifyRequestOrigin = (req, res, next) => {
  const requestOrigin = req.get('origin')

  if (requestOrigin && requestOrigin !== configuredOrigin()) {
    return res.status(403).json({ message: 'Requests from this origin are not allowed.' })
  }

  return next()
}

module.exports = verifyRequestOrigin
