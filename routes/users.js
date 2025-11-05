var User = require('../models/user');
var Task = require('../models/task');

module.exports = function(router) {
    var usersRoute = router.route('/users');
    
    usersRoute.get(function(req, res) {
        try {
            var where = req.query.where ? JSON.parse(req.query.where) : {};
            var sort = req.query.sort ? JSON.parse(req.query.sort) : {};
            var select = req.query.select ? JSON.parse(req.query.select) : {};
            var skip = req.query.skip ? parseInt(req.query.skip) : 0;
            var limit = req.query.limit ? parseInt(req.query.limit) : 0;
            var count = req.query.count === 'true';
            
            if (count) {
                User.countDocuments(where, function(err, count) {
                    if (err) {
                        return res.status(500).json({
                            message: 'Error counting users',
                            data: {}
                        });
                    }
                    return res.status(200).json({
                        message: 'OK',
                        data: count
                    });
                });
            } else {
                var query = User.find(where).select(select).sort(sort).skip(skip);
                if (limit > 0) {
                    query = query.limit(limit);
                }
                
                query.exec(function(err, users) {
                    if (err) {
                        return res.status(500).json({
                            message: 'Error retrieving users',
                            data: {}
                        });
                    }
                    return res.status(200).json({
                        message: 'OK',
                        data: users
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
    
    usersRoute.post(function(req, res) {
        console.log('=== POST REQUEST RECEIVED ===');
        console.log('req.body:', req.body);
        console.log('============================');
        if (!req.body.name || !req.body.email) {
            return res.status(400).json({
                message: 'User name and email are required',
                data: {}
            });
        }
        
        var user = new User();
        user.name = req.body.name;
        user.email = req.body.email;
        user.pendingTasks = req.body.pendingTasks || [];
        
        user.save(function(err, savedUser) {
            if (err) {
                console.log('=== SAVE ERROR ===');
                console.log(err);
                console.log('==================');
                if (err.code === 11000) {
                    return res.status(400).json({
                        message: 'User with this email already exists',
                        data: {}
                    });
                }
                return res.status(500).json({
                    message: 'Error creating user',
                    data: {}
                });
            }
            return res.status(201).json({
                message: 'User created successfully',
                data: savedUser
            });
        });
    });
    
    var userRoute = router.route('/users/:id');
    
    userRoute.get(function(req, res) {
        try {
            var select = req.query.select ? JSON.parse(req.query.select) : {};
            
            User.findById(req.params.id).select(select).exec(function(err, user) {
                if (err) {
                    return res.status(500).json({
                        message: 'Error retrieving user',
                        data: {}
                    });
                }
                if (!user) {
                    return res.status(404).json({
                        message: 'User not found',
                        data: {}
                    });
                }
                return res.status(200).json({
                    message: 'OK',
                    data: user
                });
            });
        } catch (error) {
            return res.status(400).json({
                message: 'Bad request - invalid query parameters',
                data: {}
            });
        }
    });
    
    userRoute.put(function(req, res) {
        console.log('=== PUT REQUEST RECEIVED ===');
        console.log('req.params.id:', req.params.id);
        console.log('req.body:', req.body);
        console.log('============================');
        if (!req.body.name || !req.body.email) {
            return res.status(400).json({
                message: 'User name and email are required',
                data: {}
            });
        }
        
        User.findById(req.params.id, function(err, user) {
            if (err) {
                return res.status(500).json({
                    message: 'Error finding user',
                    data: {}
                });
            }
            if (!user) {
                return res.status(404).json({
                    message: 'User not found',
                    data: {}
                });
            }
            
            var oldPendingTasks = user.pendingTasks;
            var newPendingTasks = req.body.pendingTasks || [];
    
            if (typeof newPendingTasks === 'string') {
                newPendingTasks = [newPendingTasks];
            } else if (!Array.isArray(newPendingTasks)) {
                newPendingTasks = [];
            }
            user.name = req.body.name;
            user.email = req.body.email;
            user.pendingTasks = newPendingTasks;
            
            user.save(function(err, savedUser) {
                if (err) {
                    console.log('=== FULL ERROR ===');
                    console.log(err);
                    console.log('==================');
                    if (err.code === 11000) {
                        return res.status(400).json({
                            message: 'User with this email already exists',
                            data: {}
                        });
                    }
                    return res.status(500).json({
                        message: 'Error updating user',
                        data: {}
                    });
                }
                
                var removedTasks = oldPendingTasks.filter(function(taskId) {
                    return newPendingTasks.indexOf(taskId) === -1;
                });
                
                var addedTasks = newPendingTasks.filter(function(taskId) {
                    return oldPendingTasks.indexOf(taskId) === -1;
                });
                
                Task.updateMany(
                    { _id: { $in: removedTasks } },
                    { assignedUser: '', assignedUserName: 'unassigned' },
                    function(err) {
                        if (err) {
                            console.error('Error updating removed tasks:', err);
                        }
                    }
                );
                
                Task.updateMany(
                    { _id: { $in: addedTasks } },
                    { assignedUser: savedUser._id.toString(), assignedUserName: savedUser.name },
                    function(err) {
                        if (err) {
                            console.error('Error updating added tasks:', err);
                        }
                    }
                );
                
                return res.status(200).json({
                    message: 'User updated successfully',
                    data: savedUser
                });
            });
        });
    });
    
    userRoute.delete(function(req, res) {
        User.findById(req.params.id, function(err, user) {
            if (err) {
                return res.status(500).json({
                    message: 'Error finding user',
                    data: {}
                });
            }
            if (!user) {
                return res.status(404).json({
                    message: 'User not found',
                    data: {}
                });
            }
            
            var pendingTasks = user.pendingTasks;
            
            User.deleteOne({ _id: req.params.id }, function(err) {
                if (err) {
                    return res.status(500).json({
                        message: 'Error deleting user',
                        data: {}
                    });
                }
                
                Task.updateMany(
                    { _id: { $in: pendingTasks } },
                    { assignedUser: '', assignedUserName: 'unassigned' },
                    function(err) {
                        if (err) {
                            console.error('Error unassigning tasks:', err);
                        }
                    }
                );
                
                return res.status(200).json({
                    message: 'User deleted successfully',
                    data: user
                });
            });
        });
    });
    
    return router;
};