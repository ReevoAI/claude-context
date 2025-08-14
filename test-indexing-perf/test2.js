// Test file 2
function testFunction2() {
    console.log('This is test function 2');
    const data = {
        id: 2,
        name: 'test2',
        description: 'This is a test description for item 2 with some meaningful content that should generate meaningful embeddings for performance testing'
    };
    return data;
}

class TestClass2 {
    constructor() {
        this.id = 2;
        this.name = 'TestClass2';
    }
    
    process() {
        console.log('Processing in TestClass2');
        return this.id * 2;
    }
}
