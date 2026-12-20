// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "MafiabaziShell",
    platforms: [.iOS(.v16)],
    products: [
        .library(
            name: "MafiabaziShell",
            targets: ["MafiaShellPlugin"])
    ],
    dependencies: [
        .package(name: "capacitor-ios", path: "../../ios/App/CapApp-SPM/symlinks/capacitor-ios")
    ],
    targets: [
        .target(
            name: "MafiaShellPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-ios")
            ],
            path: "ios/Sources/MafiaShellPlugin")
    ]
)
