const bcrypt = require('bcryptjs')
const mongoose = require('mongoose')
const Complaint = require('../models/Complaint')
const User = require('../models/User')
const { COMPLAINT_STATUSES } = require('../config/complaintStatuses')
const { serializeUser } = require('../utils/auth')
const { disconnectUser } = require('../services/realtime')

const BCRYPT_ROUNDS = 12

const getAccountPage = async (role, query) => {
  const filter = { role }
  if (query.search) {
    const search = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    filter.$or = [
      { name: new RegExp(search, 'i') },
      { email: new RegExp(search, 'i') },
    ]
  }

  const [accounts, total] = await Promise.all([
    User.find(filter)
      .select('name email role isActive createdAt')
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    User.countDocuments(filter),
  ])
  return {
    accounts: accounts.map((account) => ({ ...account, isActive: account.isActive !== false })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  }
}

const getOfficerWorkloads = async () => {
  const [officers, workloads] = await Promise.all([
    User.find({ role: 'officer' }).select('name email isActive createdAt').sort({ name: 1 }).lean(),
    Complaint.aggregate([
      { $match: { assignedOfficer: { $ne: null } } },
      {
        $group: {
          _id: '$assignedOfficer',
          total: { $sum: 1 },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
          active: {
            $sum: {
              $cond: [
                {
                  $in: [
                    '$status',
                    ['Assigned', 'In Progress', 'Awaiting Verification', 'Resolution Disputed', 'Reopened'],
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
  ])
  const workloadById = new Map(workloads.map((item) => [item._id.toString(), item]))
  return officers.map((officer) => ({
    ...officer,
    isActive: officer.isActive !== false,
    workload: workloadById.get(officer._id.toString()) || {
      total: 0,
      resolved: 0,
      active: 0,
    },
  }))
}

const getDashboard = async (req, res, next) => {
  try {
    const start = new Date()
    start.setUTCDate(1)
    start.setUTCMonth(start.getUTCMonth() - 5)
    start.setUTCHours(0, 0, 0, 0)
    const [citizenCount, statusGroups, monthly, recent, officers] = await Promise.all([
      User.countDocuments({ role: 'citizen' }),
      Complaint.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Complaint.aggregate([
        { $match: { createdAt: { $gte: start } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Complaint.find()
        .select('complaintId title status category updatedAt citizen assignedOfficer')
        .populate('citizen', 'name')
        .populate('assignedOfficer', 'name')
        .sort({ updatedAt: -1 })
        .limit(8)
        .lean(),
      getOfficerWorkloads(),
    ])
    const byStatus = Object.fromEntries(COMPLAINT_STATUSES.map((status) => [status, 0]))
    for (const group of statusGroups) byStatus[group._id] = group.count

    return res.status(200).json({
      stats: {
        citizens: citizenCount,
        complaints: Object.values(byStatus).reduce((sum, count) => sum + count, 0),
        pending: byStatus.Submitted + byStatus['Under Review'],
        inProgress: byStatus.Assigned + byStatus['In Progress'] + byStatus.Reopened,
        awaitingVerification: byStatus['Awaiting Verification'],
        disputed: byStatus['Resolution Disputed'],
        resolved: byStatus.Resolved,
        rejected: byStatus.Rejected,
        byStatus,
      },
      monthly: monthly.map(({ _id, count }) => ({ month: _id, count })),
      recent,
      officers,
    })
  } catch (error) {
    return next(error)
  }
}

const listOfficers = async (req, res, next) => {
  try {
    return res.status(200).json({ officers: await getOfficerWorkloads() })
  } catch (error) {
    return next(error)
  }
}

const listCitizens = async (req, res, next) => {
  try {
    return res.status(200).json(await getAccountPage('citizen', req.validatedQuery))
  } catch (error) {
    return next(error)
  }
}

const createOfficer = async (req, res, next) => {
  try {
    const password = await bcrypt.hash(req.body.password, BCRYPT_ROUNDS)
    const officer = await User.create({
      name: req.body.name,
      email: req.body.email,
      password,
      role: 'officer',
      isActive: true,
      createdBy: req.user._id,
    })

    return res.status(201).json({
      message: 'Officer account created successfully.',
      user: serializeUser(officer),
    })
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account with that email already exists.' })
    }

    return next(error)
  }
}

const updateOfficer = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid officer ID.' })
    }

    const officer = await User.findOne({ _id: req.params.id, role: 'officer' }).select(
      '+sessionVersion',
    )
    if (!officer) return res.status(404).json({ message: 'Officer not found.' })

    const changes = { ...req.body }
    const shouldRevokeSessions =
      changes.isActive === false || Object.prototype.hasOwnProperty.call(changes, 'password')
    if (changes.password) changes.password = await bcrypt.hash(changes.password, BCRYPT_ROUNDS)
    if (shouldRevokeSessions) officer.sessionVersion += 1
    for (const [key, value] of Object.entries(changes)) officer[key] = value
    await officer.save()
    if (shouldRevokeSessions) disconnectUser(officer._id)

    return res.status(200).json({
      message: 'Officer account updated successfully.',
      user: serializeUser(officer),
    })
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account with that email already exists.' })
    }
    return next(error)
  }
}

const updateCitizenStatus = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid citizen ID.' })
    }
    const citizen = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'citizen' },
      { $set: { isActive: req.body.isActive }, $inc: { sessionVersion: 1 } },
      { returnDocument: 'after', runValidators: true },
    )
    if (!citizen) return res.status(404).json({ message: 'Citizen not found.' })
    disconnectUser(citizen._id)

    return res.status(200).json({
      message: `Citizen account ${citizen.isActive ? 'activated' : 'deactivated'} successfully.`,
      user: serializeUser(citizen),
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = {
  createOfficer,
  getDashboard,
  listCitizens,
  listOfficers,
  updateCitizenStatus,
  updateOfficer,
}
