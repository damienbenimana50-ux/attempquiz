// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title PlacementLog
/// @notice Shared attachment logbook for a TVET college, a host company and a student.
/// @dev Personal names and phone numbers stay off-chain. Only hashes and wallet addresses are stored.
contract PlacementLog is AccessControl {
    uint256 public nextPlacementId = 1;
    uint256 public nextLogId = 1;

    enum PlacementStatus {
        None,
        Active,
        Approved
    }

    enum LogStatus {
        None,
        Submitted,
        Confirmed,
        Disputed,
        Replaced
    }

    struct Placement {
        uint256 id;
        bytes32 studentIdHash;
        address student;
        address supervisor;
        address assessor;
        uint32 startDay;
        uint32 endDay;
        PlacementStatus status;
        uint32 submittedCount;
        uint32 confirmedCount;
    }

    struct DailyLog {
        uint256 id;
        uint256 placementId;
        uint32 day;
        bytes32 contentHash;
        LogStatus status;
        bytes32 reasonHash;
        uint256 replacedBy;
    }

    mapping(uint256 => Placement) private _placements;
    mapping(uint256 => DailyLog) private _logs;
    mapping(uint256 => uint256[]) private _placementLogIds;
    mapping(uint256 => mapping(uint32 => uint256)) public activeLogByDay;

    event PlacementRegistered(
        uint256 indexed placementId,
        bytes32 indexed studentIdHash,
        address indexed student,
        address supervisor,
        address assessor,
        uint32 startDay,
        uint32 endDay
    );
    event LogSubmitted(
        uint256 indexed logId,
        uint256 indexed placementId,
        uint32 day,
        bytes32 contentHash
    );
    event LogConfirmed(uint256 indexed logId, uint256 indexed placementId);
    event LogDisputed(uint256 indexed logId, uint256 indexed placementId, bytes32 reasonHash);
    event LogReplaced(
        uint256 indexed oldLogId,
        uint256 indexed newLogId,
        uint256 indexed placementId,
        bytes32 contentHash
    );
    event PlacementApproved(uint256 indexed placementId, address indexed assessor);

    error InvalidAddress();
    error RolesMustDiffer();
    error InvalidDayRange();
    error EmptyHash();
    error PlacementNotFound();
    error PlacementNotActive();
    error LogNotFound();
    error NotAssignedStudent();
    error NotAssignedSupervisor();
    error NotAssignedAssessor();
    error DayOutOfRange();
    error DayAlreadyLogged();
    error LogNotSubmitted();
    error LogNotDisputed();
    error UnconfirmedLogsRemain();
    error NoConfirmedLogs();

    constructor(address admin) {
        if (admin == address(0)) revert InvalidAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function registerPlacement(
        bytes32 studentIdHash,
        address student,
        address supervisor,
        address assessor,
        uint32 startDay,
        uint32 endDay
    ) external onlyRole(DEFAULT_ADMIN_ROLE) returns (uint256 placementId) {
        if (studentIdHash == bytes32(0)) revert EmptyHash();
        if (student == address(0) || supervisor == address(0) || assessor == address(0)) {
            revert InvalidAddress();
        }
        if (student == supervisor || student == assessor || supervisor == assessor) {
            revert RolesMustDiffer();
        }
        if (startDay == 0 || endDay < startDay) revert InvalidDayRange();

        placementId = nextPlacementId++;
        _placements[placementId] = Placement({
            id: placementId,
            studentIdHash: studentIdHash,
            student: student,
            supervisor: supervisor,
            assessor: assessor,
            startDay: startDay,
            endDay: endDay,
            status: PlacementStatus.Active,
            submittedCount: 0,
            confirmedCount: 0
        });

        emit PlacementRegistered(
            placementId,
            studentIdHash,
            student,
            supervisor,
            assessor,
            startDay,
            endDay
        );
    }

    function submitLog(
        uint256 placementId,
        uint32 day,
        bytes32 contentHash
    ) external returns (uint256 logId) {
        Placement storage placement = _requireActivePlacement(placementId);
        if (msg.sender != placement.student) revert NotAssignedStudent();
        if (contentHash == bytes32(0)) revert EmptyHash();
        if (day < placement.startDay || day > placement.endDay) revert DayOutOfRange();
        if (activeLogByDay[placementId][day] != 0) revert DayAlreadyLogged();

        logId = _storeLog(placementId, day, contentHash);
        placement.submittedCount += 1;
        emit LogSubmitted(logId, placementId, day, contentHash);
    }

    function confirmLog(uint256 logId) external {
        DailyLog storage dailyLog = _requireLog(logId);
        Placement storage placement = _requireActivePlacement(dailyLog.placementId);
        if (msg.sender != placement.supervisor) revert NotAssignedSupervisor();
        if (dailyLog.status != LogStatus.Submitted) revert LogNotSubmitted();

        dailyLog.status = LogStatus.Confirmed;
        placement.confirmedCount += 1;
        emit LogConfirmed(logId, dailyLog.placementId);
    }

    function disputeLog(uint256 logId, bytes32 reasonHash) external {
        DailyLog storage dailyLog = _requireLog(logId);
        Placement storage placement = _requireActivePlacement(dailyLog.placementId);
        if (msg.sender != placement.supervisor) revert NotAssignedSupervisor();
        if (dailyLog.status != LogStatus.Submitted) revert LogNotSubmitted();
        if (reasonHash == bytes32(0)) revert EmptyHash();

        dailyLog.status = LogStatus.Disputed;
        dailyLog.reasonHash = reasonHash;
        emit LogDisputed(logId, dailyLog.placementId, reasonHash);
    }

    function replaceDisputedLog(
        uint256 oldLogId,
        bytes32 newContentHash
    ) external returns (uint256 newLogId) {
        DailyLog storage oldLog = _requireLog(oldLogId);
        Placement storage placement = _requireActivePlacement(oldLog.placementId);
        if (msg.sender != placement.student) revert NotAssignedStudent();
        if (oldLog.status != LogStatus.Disputed) revert LogNotDisputed();
        if (newContentHash == bytes32(0)) revert EmptyHash();

        newLogId = _storeLog(oldLog.placementId, oldLog.day, newContentHash);
        oldLog.status = LogStatus.Replaced;
        oldLog.replacedBy = newLogId;
        emit LogReplaced(oldLogId, newLogId, oldLog.placementId, newContentHash);
        emit LogSubmitted(newLogId, oldLog.placementId, oldLog.day, newContentHash);
    }

    function approvePlacement(uint256 placementId) external {
        Placement storage placement = _requireActivePlacement(placementId);
        if (msg.sender != placement.assessor) revert NotAssignedAssessor();
        if (placement.submittedCount == 0) revert NoConfirmedLogs();
        if (placement.confirmedCount != placement.submittedCount) revert UnconfirmedLogsRemain();

        placement.status = PlacementStatus.Approved;
        emit PlacementApproved(placementId, msg.sender);
    }

    function getPlacement(uint256 placementId) external view returns (Placement memory) {
        Placement memory placement = _placements[placementId];
        if (placement.status == PlacementStatus.None) revert PlacementNotFound();
        return placement;
    }

    function getLog(uint256 logId) external view returns (DailyLog memory) {
        DailyLog memory dailyLog = _logs[logId];
        if (dailyLog.status == LogStatus.None) revert LogNotFound();
        return dailyLog;
    }

    function getPlacementLogIds(uint256 placementId) external view returns (uint256[] memory) {
        if (_placements[placementId].status == PlacementStatus.None) revert PlacementNotFound();
        return _placementLogIds[placementId];
    }

    function _storeLog(
        uint256 placementId,
        uint32 day,
        bytes32 contentHash
    ) private returns (uint256 logId) {
        logId = nextLogId++;
        _logs[logId] = DailyLog({
            id: logId,
            placementId: placementId,
            day: day,
            contentHash: contentHash,
            status: LogStatus.Submitted,
            reasonHash: bytes32(0),
            replacedBy: 0
        });
        _placementLogIds[placementId].push(logId);
        activeLogByDay[placementId][day] = logId;
    }

    function _requireActivePlacement(
        uint256 placementId
    ) private view returns (Placement storage placement) {
        placement = _placements[placementId];
        if (placement.status == PlacementStatus.None) revert PlacementNotFound();
        if (placement.status != PlacementStatus.Active) revert PlacementNotActive();
    }

    function _requireLog(uint256 logId) private view returns (DailyLog storage dailyLog) {
        dailyLog = _logs[logId];
        if (dailyLog.status == LogStatus.None) revert LogNotFound();
    }
}
