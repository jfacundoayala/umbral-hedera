// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.24;

/// Registro público de las obras de UMBRAL en Hedera.
/// Cada obra queda unida a su colección de NFTs (HTS), a su tema de huellas (HCS), a su artista
/// y al código (SHA-256) del contenido que el artista firmó al pagar. Solo UMBRAL registra, una vez por obra.
contract UmbralRegistro {
    struct Obra {
        address artista;
        uint64 tema;
        bytes32 digest;
        uint64 fecha;
    }

    address public immutable umbral;
    mapping(address => Obra) public obras; // colección (token HTS) => obra
    address[] public colecciones;

    event ObraRegistrada(address indexed coleccion, address indexed artista, uint64 tema, bytes32 digest);

    constructor() {
        umbral = msg.sender;
    }

    function registrar(address coleccion, address artista, uint64 tema, bytes32 digest) external {
        require(msg.sender == umbral, "solo UMBRAL");
        require(obras[coleccion].fecha == 0, "ya registrada");
        obras[coleccion] = Obra(artista, tema, digest, uint64(block.timestamp));
        colecciones.push(coleccion);
        emit ObraRegistrada(coleccion, artista, tema, digest);
    }

    function cantidad() external view returns (uint256) {
        return colecciones.length;
    }
}
