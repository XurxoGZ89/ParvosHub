const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const cobeeController = require('../controllers/cobeeController');
const personalController = require('../controllers/personalController');
const { authenticateToken } = require('../middleware/auth');

// Todas las rutas requieren autenticación
router.use(authenticateToken);

// Operaciones de usuario
router.get('/operations', userController.getUserOperations);
router.patch('/operations/categoria', personalController.recategorizar);
router.post('/operations', userController.createUserOperation);
router.put('/operations/:id', userController.updateUserOperation);
router.delete('/operations/:id', userController.deleteUserOperation);

// Cuentas de usuario
router.get('/accounts', userController.getUserAccounts);

// Cobee (retribución flexible)
router.get('/cobee', cobeeController.getCobeeConfig);
router.put('/cobee', cobeeController.updateCobeeConfig);

// Presupuestos de usuario
router.get('/budgets', userController.getUserBudgets);
router.get('/budgets/:year/:month', userController.getUserBudgetsByMonth);
router.post('/budgets/:year/:month', userController.saveUserBudgets);

// Metas de ahorro de usuario
router.get('/goals', userController.getUserGoals);
router.post('/goals', userController.createUserGoal);
router.put('/goals/:id', userController.updateUserGoal);
router.delete('/goals/:id', userController.deleteUserGoal);

// Revisión del mes (cuenta personal v2)
router.get('/categorias', personalController.getCategoriasConfig);
router.put('/categorias', personalController.setCategoriasConfig);
router.get('/revision', personalController.getEstadoRevision);
router.put('/revision/meses/:mes', personalController.setMesRevisado);
router.post('/revision/:tipo', personalController.addDecision);
router.delete('/revision/:tipo', personalController.removeDecision);

// Resúmenes
router.get('/dashboard-summary', userController.getUserDashboardSummary);
router.get('/summary/:month', userController.getUserMonthlySummary);
router.get('/summary/year/:year', userController.getUserAnnualSummary);
router.get('/total-savings', userController.getTotalSavings);

module.exports = router;
