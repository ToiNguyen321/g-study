// Isolated UIKit host for physical T28 engine QA. No app DB, account, network,
// microphone or production bundle identity. Uses only approved bundled fixtures.
#import <UIKit/UIKit.h>
#import <mach/mach.h>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>

int t28_ort_main(int argc, char** argv);
static uint64_t footprint() {
  task_vm_info_data_t info{};
  mach_msg_type_number_t count = TASK_VM_INFO_COUNT;
  return task_info(mach_task_self(), TASK_VM_INFO, (task_info_t)&info, &count) == KERN_SUCCESS ? info.phys_footprint : 0;
}

@interface T28ProbeDelegate : UIResponder <UIApplicationDelegate>
@property(nonatomic, strong) UIWindow* window;
@end
@implementation T28ProbeDelegate
- (BOOL)application:(UIApplication*)application didFinishLaunchingWithOptions:(NSDictionary*)options {
  self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
  UIViewController* controller = [UIViewController new];
  controller.view.backgroundColor = UIColor.systemBackgroundColor;
  UILabel* label = [[UILabel alloc] initWithFrame:CGRectInset(self.window.bounds, 24, 90)];
  label.numberOfLines = 0;
  label.text = @"T28 isolated engine QA\nNo production data is used.";
  [controller.view addSubview:label];
  self.window.rootViewController = controller;
  [self.window makeKeyAndVisible];
  NSArray<NSString*>* args = NSProcessInfo.processInfo.arguments;
  NSUInteger flag = [args indexOfObject:@"--case"];
  if (flag == NSNotFound || flag + 1 >= args.count) return YES;
  NSString* selected = args[flag + 1];
  NSDictionary* modes = @{
    @"minilm": @[@"model-minilm.onnx", @"input-minilm.txt", @""],
    @"grammar": @[@"model-grammar.onnx", @"input-grammar.txt", @"grammar"],
    @"nli-int8": @[@"model-nli-int8.onnx", @"input-nli.txt", @"nli"],
    @"nli-q4f16": @[@"model-nli-q4f16.onnx", @"input-nli.txt", @"nli"]
  };
  NSArray* mode = modes[selected];
  if (!mode) { label.text = @"Unsupported QA case"; return YES; }
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    NSString* bundle = NSBundle.mainBundle.bundlePath;
    NSString* documents = NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject;
    NSString* base = [documents stringByAppendingPathComponent:selected];
    std::ifstream input([[bundle stringByAppendingPathComponent:mode[1]] fileSystemRepresentation]);
    std::ofstream output([[base stringByAppendingString:@".jsonl"] fileSystemRepresentation]);
    std::ofstream metadata([[base stringByAppendingString:@"-metadata.jsonl"] fileSystemRepresentation]);
    if (!input || !output || !metadata) {
      dispatch_async(dispatch_get_main_queue(), ^{ label.text = @"QA fixture file unavailable"; });
      return;
    }
    auto* oldIn = std::cin.rdbuf(input.rdbuf());
    auto* oldOut = std::cout.rdbuf(output.rdbuf());
    auto* oldError = std::cerr.rdbuf(metadata.rdbuf());
    std::cin.clear();
    std::vector<std::string> values = {"t28-probe", [[bundle stringByAppendingPathComponent:mode[0]] fileSystemRepresentation]};
    if ([mode[2] length]) values.emplace_back([mode[2] UTF8String]);
    std::vector<char*> nativeArgs;
    for (auto& value : values) nativeArgs.push_back(value.data());
    const auto before = footprint();
    const auto thermalBefore = NSProcessInfo.processInfo.thermalState;
    const auto began = CFAbsoluteTimeGetCurrent();
    const int result = t28_ort_main((int)nativeArgs.size(), nativeArgs.data());
    const double elapsed = (CFAbsoluteTimeGetCurrent() - began) * 1000;
    const auto after = footprint();
    std::cout.flush(); std::cerr.flush();
    std::cin.rdbuf(oldIn); std::cout.rdbuf(oldOut); std::cerr.rdbuf(oldError);
    NSDictionary* summary = @{
      @"case": selected, @"status": @(result), @"elapsedMs": @(elapsed),
      @"physicalFootprintBeforeBytes": @(before), @"physicalFootprintAfterReleaseBytes": @(after),
      @"thermalBefore": @(thermalBefore), @"thermalAfter": @(NSProcessInfo.processInfo.thermalState),
      @"scope": @"Physical CPU engine QA only; not RN/UI/held-out/battery acceptance"
    };
    [[NSJSONSerialization dataWithJSONObject:summary options:NSJSONWritingPrettyPrinted error:nil]
      writeToFile:[base stringByAppendingString:@"-summary.json"] atomically:YES];
    dispatch_async(dispatch_get_main_queue(), ^{
      NSString* outcome = result == 0 ? @"Chạy thành công" : [NSString stringWithFormat:@"Chạy thất bại (mã %d)", result];
      label.text = [NSString stringWithFormat:@"T28 %@: %@\nBáo cáo đã lưu trong app QA.\nĐây là kiểm tra engine, không phải điểm chấm.", selected, outcome];
    });
  });
  return YES;
}
@end
int main(int argc, char** argv) {
  @autoreleasepool { return UIApplicationMain(argc, argv, nil, NSStringFromClass(T28ProbeDelegate.class)); }
}
