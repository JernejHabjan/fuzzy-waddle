const StunnedStationaryBranch = `
    sequence {
        condition [IsStunned]
        action [Succeed]
    }
`;

const AutoAssignStationaryOrder = `
root [AutoAssignStationaryOrder] {
    selector {
        sequence {
            condition [HasSpellComponent]
            condition [HasAutocastSpellReady]
            action [CastAutocastSpell]
        }
        sequence {
            condition [Attacked]
            condition [HasAttackComponent]
            action [AssignEnemyInRange, "retaliation"]
        }
        sequence {
            condition [HasAttackComponent]
            action [AssignEnemyInRange, "vision"]
        }
    }
}
`;

/** Idle stationary actors only acquire enemies already inside weapon range, without movement assumptions. */
export const StationaryPawnIdleMdsl = `
root {
    selector {
        ${StunnedStationaryBranch}
        sequence {
            flip { condition [IsStunned] }
            branch [AutoAssignStationaryOrder]
        }
    }
}
${AutoAssignStationaryOrder}
`;

/** Stationary combat tree for non-moving mobs and defensive towers without a MovementSystem. */
export const StationaryPawnAiControllerMdsl = `
root {
    selector {
        ${StunnedStationaryBranch}
        sequence {
            flip { condition [IsStunned] }
            selector {
                fail {
                    sequence {
                        condition [OrderExistsInQueue]
                        action [AssignNextOrderFromQueue]
                    }
                }
                branch [ExecuteStationaryOrder]
                branch [AutoAssignStationaryOrder]
            }
        }
    }
}

${AutoAssignStationaryOrder}

root [ExecuteStationaryOrder] {
    selector {
        sequence {
            condition [PlayerOrderIs, "holdPosition"]
            action [HoldPosition]
        }
        sequence {
            condition [PlayerOrderIs, "stop"]
            succeed {
                action [Stop, "Stop - Order Complete"]
            }
        }
        branch [StationaryAttack]
        sequence {
            condition [TargetOrLocationExists]
            action [Stop, "Stationary - Unsupported Order"]
        }
    }
}

root [StationaryAttack] {
    sequence {
        condition [PlayerOrderIs, "attack"]
        succeed {
            selector {
                sequence {
                    flip {
                        condition [HasAttackComponent]
                    }
                    action [Stop, "Attack - No Attack Component"]
                }

                sequence {
                    flip {
                        condition [TargetExists]
                    }
                    flip {
                        action [AssignInRangeEnemyToCurrentOrder]
                    }
                    action [Stop, "Attack - No In-Range Target"]
                }

                sequence {
                    flip {
                        condition [TargetIsAlive]
                    }
                    action [Stop, "Attack - Target Not Alive"]
                }

                sequence {
                    flip {
                        condition [CanAttackCurrentTarget]
                    }
                    action [Stop, "Attack - Target Not Attackable"]
                }

                sequence {
                    flip {
                        action [InRange, "attack"]
                    }
                    action [Stop, "Attack - Target Out Of Range"]
                }

                sequence {
                    flip {
                        condition [CooldownReady, "attack"]
                    }
                    wait [5] until [CooldownReady, "attack"]
                }

                sequence {
                    flip {
                        parallel {
                            condition [SelfIsAlive]
                            condition [TargetIsAlive]
                            action [InRange, "attack"]
                        }
                    }
                    action [Stop, "Attack - Validation Failed"]
                }

                action [Attack]
            }
        }
    }
}
`;
