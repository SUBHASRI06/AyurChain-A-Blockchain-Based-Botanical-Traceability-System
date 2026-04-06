// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract SupplyChain {

    uint public herbCount = 0;

    // --- ROLES ---
    address public owner;       // deployer (admin)
    address public lab;         // who can verify herbs

    // --- EVENTS ---
    event HerbHarvested(uint indexed id, string name, address farmer);
    event HerbVerified(uint indexed id, string result, address lab);
    event LabChanged(address newLab);

    constructor() {
        owner = msg.sender;
        lab   = msg.sender; // by default, deployer is also the lab
    }

    // --- STRUCTS ---
    struct Herb {
        uint    id;
        string  name;
        string  location;
        uint    harvestDate;
        address farmer;
        bool    isVerified;
        string  labResult;
    }

    struct History {
        string stage;
        string data;
        uint   timestamp;
    }

    // --- STORAGE ---
    mapping(uint => Herb)      public herbs;
    mapping(uint => History[]) private traceMap;

    // --- MODIFIERS ---
    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    modifier onlyLab() {
        require(msg.sender == lab, "Only lab allowed");
        _;
    }

    // ADMIN: assign a different wallet as the lab
    function setLab(address _newLab) public onlyOwner {
        require(_newLab != address(0), "Invalid address");
        lab = _newLab;
        emit LabChanged(_newLab);
    }

    // FARMER: create a new herb batch
    function harvestHerb(string memory _name, string memory _location) public {
        require(bytes(_name).length > 0,     "Name required");
        require(bytes(_location).length > 0, "Location required");

        herbCount++;

        herbs[herbCount] = Herb({
            id:          herbCount,
            name:        _name,
            location:    _location,
            harvestDate: block.timestamp,
            farmer:      msg.sender,
            isVerified:  false,
            labResult:   ""
        });

        traceMap[herbCount].push(History("Harvested", _location, block.timestamp));
        emit HerbHarvested(herbCount, _name, msg.sender);
    }

    // LAB: verify a batch
    function verifyHerb(uint _id, string memory _result) public onlyLab {
        require(_id > 0 && _id <= herbCount, "Invalid batch ID");
        require(!herbs[_id].isVerified,      "Already verified");
        require(bytes(_result).length > 0,   "Result required");

        herbs[_id].isVerified = true;
        herbs[_id].labResult  = _result;

        traceMap[_id].push(History("Verified", _result, block.timestamp));
        emit HerbVerified(_id, _result, msg.sender);
    }

    // CONSUMER: get full trace history
    function getTrace(uint _id) public view returns (History[] memory) {
        require(_id > 0 && _id <= herbCount, "Invalid batch ID");
        return traceMap[_id];
    }

    // UTILITY: check if a wallet is the lab (used by frontend)
    function isLab(address _addr) public view returns (bool) {
        return _addr == lab;
    }
}