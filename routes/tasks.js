var Task = require('../models/task');
var User = require('../models/user');

module.exports = function(router) {
    var tasksRoute = router.route('/tasks');
    
    tasksRoute.get(function(req, res) {
        try {
            var where = req.query.where ? JSON.parse(req.query.where) : {};
            var sort = req.query.sort ? JSON.parse(req.query.sort) : {};
            var select = req.query.select ? JSON.parse(req.query.select) : {};
            var skip = req.query.skip ? parseInt(req.query.skip) : 0;
            var limit = req.query.limit ? parseInt(req.query.limit) : 100;
            var count = req.query.count === 'true';
            
            if (count) {
                Task.countDocuments(where, function(err, count) {
                    if (err) {
                        return res.status(500).json({
                            message: 'Error counting tasks',
                            data: {}
                        });
                    }
                    return res.status(200).json({
                        message: 'OK',
                        data: count
                    });
                });
            } else {
                var query = Task.find(where).select(select).sort(sort).skip(skip).limit(limit);
                
                query.exec(function(err, tasks) {
                    if (err) {
                        return res.status(500).json({
                            message: 'Error retrieving tasks',
                            data: {}
                        });
                    }
                    return res.status(200).json({
                        message: 'OK',
                        data: tasks
                    });
                });
            }
        } catch (error) {
            return res.status(400).json({
                message: 'Bad request - invalid query parameters',
                data: {}
            });
        }
    });
    
    tasksRoute.post(function(req, res) {
        if (!req.body.name || !req.body.deadline) {
            return res.status(400).json({
                message: 'Task name and deadline are required',
                data: {}
            });
        }
        
        var task = new Task();
        task.name = req.body.name;
        task.description = req.body.description || '';
        task.deadline = req.body.deadline;
        task.completed = req.body.completed || false;
        task.assignedUser = req.body.assignedUser || '';
        task.assignedUserName = req.body.assignedUserName || 'unassigned';
        
        task.save(function(err, savedTask) {
            if (err) {
                return res.status(500).json({
                    message: 'Error creating task',
                    data: {}
                });
            }
            
            if (savedTask.assignedUser && savedTask.assignedUser !== '') {
                User.findById(savedTask.assignedUser, function(err, user) {
                    if (!err && user) {
                        if (user.pendingTasks.indexOf(savedTask._id.toString()) === -1) {
                            user.pendingTasks.push(savedTask._id.toString());
                            user.save(function(err) {
                                if (err) {
                                    console.error('Error updating user pending tasks:', err);
                                }
                            });
                        }
                    }
                });
            }
            
            return res.status(201).json({
                message: 'Task created successfully',
                data: savedTask
            });
        });
    });
    
    var taskRoute = router.route('/tasks/:id');
    
    taskRoute.get(function(req, res) {
        try {
            var select = req.query.select ? JSON.parse(req.query.select) : {};
            
            Task.findById(req.params.id).select(select).exec(function(err, task) {
                if (err) {
                    return res.status(500).json({
                        message: 'Error retrieving task',
                        data: {}
                    });
                }
                if (!task) {
                    return res.status(404).json({
                        message: 'Task not found',
                        data: {}
                    });
                }
                return res.status(200).json({
                    message: 'OK',
                    data: task
                });
            });
        } catch (error) {
            return res.status(400).json({
                message: 'Bad request - invalid query parameters',
                data: {}
            });
        }
    });
    
    taskRoute.put(function(req, res) {
        if (!req.body.name || !req.body.deadline) {
            return res.status(400).json({
                message: 'Task name and deadline are required',
                data: {}
            });
        }
        
        Task.findById(req.params.id, function(err, task) {
            if (err) {
                return res.status(500).json({
                    message: 'Error finding task',
                    data: {}
                });
            }
            if (!task) {
                return res.status(404).json({
                    message: 'Task not found',
                    data: {}
                });
            }
            
            var oldAssignedUser = task.assignedUser;
            var newAssignedUser = req.body.assignedUser || '';
            
            task.name = req.body.name;
            task.description = req.body.description || '';
            task.deadline = req.body.deadline;
            task.completed = req.body.completed || false;
            task.assignedUser = newAssignedUser;
            task.assignedUserName = req.body.assignedUserName || 'unassigned';
            
            task.save(function(err, savedTask) {
                if (err) {
                    return res.status(500).json({
                        message: 'Error updating task',
                        data: {}
                    });
                }
                
                if (oldAssignedUser && oldAssignedUser !== '' && oldAssignedUser !== newAssignedUser) {
                    User.findById(oldAssignedUser, function(err, user) {
                        if (!err && user) {
                            var index = user.pendingTasks.indexOf(savedTask._id.toString());
                            if (index > -1) {
                                user.pendingTasks.splice(index, 1);
                                user.save(function(err) {
                                    if (err) {
                                        console.error('Error removing task from old user:', err);
                                    }
                                });
                            }
                        }
                    });
                }
                
                if (newAssignedUser && newAssignedUser !== '' && newAssignedUser !== oldAssignedUser) {
                    User.findById(newAssignedUser, function(err, user) {
                        if (!err && user) {
                            if (user.pendingTasks.indexOf(savedTask._id.toString()) === -1) {
                                user.pendingTasks.push(savedTask._id.toString());
                                user.save(function(err) {
                                    if (err) {
                                        console.error('Error adding task to new user:', err);
                                    }
                                });
                            }
                        }
                    });
                }
                
                return res.status(200).json({
                    message: 'Task updated successfully',
                    data: savedTask
                });
            });
        });
    });
    
    taskRoute.delete(function(req, res) {
        Task.findById(req.params.id, function(err, task) {
            if (err) {
                return res.status(500).json({
                    message: 'Error finding task',
                    data: {}
                });
            }
            if (!task) {
                return res.status(404).json({
                    message: 'Task not found',
                    data: {}
                });
            }
            
            var assignedUser = task.assignedUser;
            
            Task.deleteOne({ _id: req.params.id }, function(err) {
                if (err) {
                    return res.status(500).json({
                        message: 'Error deleting task',
                        data: {}
                    });
                }
                
                if (assignedUser && assignedUser !== '') {
                    User.findById(assignedUser, function(err, user) {
                        if (!err && user) {
                            var index = user.pendingTasks.indexOf(req.params.id);
                            if (index > -1) {
                                user.pendingTasks.splice(index, 1);
                                user.save(function(err) {
                                    if (err) {
                                        console.error('Error removing task from user:', err);
                                    }
                                });
                            }
                        }
                    });
                }
                
                return res.status(200).json({
                    message: 'Task deleted successfully',
                    data: task
                });
            });
        });
    });
    
    return router;
};