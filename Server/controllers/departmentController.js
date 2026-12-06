const asyncHandler = require('express-async-handler');
const Department = require('../models/Department');
const AppError = require('../utils/AppError');

// @desc   List all active departments (used to populate category dropdowns)
// @route  GET /api/departments
// @access Public
const getDepartments = asyncHandler(async (req, res) => {
  const departments = await Department.find({ isActive: true })
    .populate('headAdmin', 'name email')
    .sort({ name: 1 });

  res.status(200).json({ success: true, data: departments });
});

// Management list includes inactive departments; kept on a private route so
// public dropdowns never expose deactivated departments.
const getDepartmentsForAdmin = asyncHandler(async (req, res) => {
  const departments = await Department.find()
    .populate('headAdmin', 'name email isActive')
    .sort({ name: 1 });
  res.status(200).json({ success: true, data: departments });
});

// @desc   Create a new department
// @route  POST /api/departments
// @access Super Admin
const createDepartment = asyncHandler(async (req, res, next) => {
  const { name, description } = req.body;

  try {
    const department = await Department.create({
      name,
      description,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, data: department });
  } catch (error) {
    if (error.code === 11000) {
      return next(new AppError('A department with this name already exists', 409));
    }
    throw error;
  }
});

// @desc   Update name, description, or head admin
// @route  PATCH /api/departments/:id
// @access Super Admin
const updateDepartment = asyncHandler(async (req, res, next) => {
  const department = await Department.findById(req.params.id);
  if (!department) {
    return next(new AppError('Department not found', 404));
  }

  Object.assign(department, req.body);

  try {
    await department.save();
    res.status(200).json({ success: true, message: 'Department updated', data: department });
  } catch (error) {
    if (error.code === 11000) {
      return next(new AppError('A department with this name already exists', 409));
    }
    throw error;
  }
});

// @desc   Soft delete (isActive = false)
// @route  DELETE /api/departments/:id
// @access Super Admin
const deleteDepartment = asyncHandler(async (req, res, next) => {
  const department = await Department.findById(req.params.id);
  if (!department) {
    return next(new AppError('Department not found', 404));
  }

  department.isActive = false;
  await department.save();

  res.status(200).json({ success: true, message: 'Department deactivated' });
});

module.exports = { getDepartments, getDepartmentsForAdmin, createDepartment, updateDepartment, deleteDepartment };
